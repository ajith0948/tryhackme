/**
 * Keeps a logged-in person's chats in their account. Plain code with its fetch and timers passed in, so it is tested
 * without React. use-saved-chats.ts is the thin hook around it. See docs/ACCOUNTS.md, "Saving on the screen".
 *
 * The idea: after every change, work out what the server should hold for each chat ("put this", or "delete it") and
 * keep the newest wish per chat in `desired`. One request goes out at a time, so a delete and a later save of the
 * same chat (Undo) can never overtake each other. A failed request is tried again after 2, 4, 8 … 60 seconds.
 *
 * Never log a request or a chat: it holds the client's text.
 */
import { FIRST_CHAT_ID, type Chat, type ChatsAction, type ChatsState } from "@/lib/chats";
import { newId } from "@/lib/draft";
import { fromSaved, toSaved } from "@/lib/saved-chat";

export type SaveStatus =
  | "guest"
  | "loading"
  | "saving"
  | "saved"
  | "retrying"
  | "full"
  /** The server will never take one of the chats as it is (too long). The others are saved. */
  | "refused"
  /** The login is gone (it ran out, or was ended on another device). Nothing is sent any more. */
  | "signed-out";

export const SAVE_DELAY_MS = 1500;
export const MAX_RETRY_SECONDS = 60;
/** How long logging out waits for the last save. A dead network must not keep anyone logged in. */
export const SETTLE_LIMIT_MS = 4000;
/** Browsers allow about 64 KB of keepalive requests at once. */
export const KEEPALIVE_MAX_BYTES = 60_000;

type Timer = unknown;

export interface SyncDeps {
  fetch: (url: string, init: RequestInit) => Promise<{ status: number; json(): Promise<unknown> }>;
  setTimeout: (run: () => void, ms: number) => Timer;
  clearTimeout: (timer: Timer) => void;
  dispatch: (action: ChatsAction) => void;
  onStatus: (status: SaveStatus) => void;
  newId?: () => string;
}

/** What one request is about: the JSON to save, or null to delete. */
type Body = string | null;

const url = (id: string) => `/api/chats/${encodeURIComponent(id)}`;
const retryDelay = (failures: number) => Math.min(MAX_RETRY_SECONDS, 2 ** failures) * 1000;

/** A chat with something worth keeping. An emptied chat is not saved, and one saved before is deleted. */
function hasContent(chat: Chat): boolean {
  return chat.result !== null || chat.text.trim() !== "" || chat.reply.trim() !== "";
}

/** The JSON for one chat, worked out once per chat object (the reducer keeps untouched chats as they are). */
const savedJson = new WeakMap<Chat, { id: string; json: string }>();
function jsonOf(chat: Chat, serverId: string): string {
  const known = savedJson.get(chat);
  if (known?.id === serverId) return known.json;
  const json = JSON.stringify(toSaved({ ...chat, id: serverId }));
  savedJson.set(chat, { id: serverId, json });
  return json;
}

export class SavedChatsSync {
  private user: string | null = null;
  /** Bumped whenever the person changes. An answer that belongs to an older number is ignored. */
  private generation = 0;
  private loaded = false;
  private stopped = false;
  private latest: ChatsState | null = null;
  /** After a reset is dispatched, states that still hold the old person's chats are ignored. */
  private awaitingReset: string | null = null;

  /** What the server holds, by server id. */
  private remote = new Map<string, string>();
  /** What it should hold, not sent yet. */
  private desired = new Map<string, Body>();
  private inflight = new Map<string, Body>();
  /** Saves the server refused for good (409 full, 400, 413): not tried again until the chat changes. */
  private refused = new Map<string, { body: string; full: boolean }>();
  /** Chats on the screen at the last look, by server id. A chat that left it was deleted. */
  private present = new Set<string>();
  /** FIRST_CHAT_ID is the same in every tab, so it is saved under a fresh id of its own. */
  private firstServerId: string | null = null;

  private controllers = new Set<AbortController>();
  private saveTimer: Timer | null = null;
  private retryTimer: Timer | null = null;
  private failures = 0;
  private loadFailures = 0;
  private status: SaveStatus = "guest";
  /** Callers of `settle` that are still waiting. */
  private waiting = new Set<() => void>();

  constructor(private deps: SyncDeps) {}

  /** The person who is logged in, or null for a guest. A guest makes no request at all. */
  setUser(userId: string | null): void {
    if (userId === this.user) return;
    const before = this.user;
    this.reset();
    this.user = userId;
    if (before !== null) {
      // Logging out, or someone else logging in on this screen: the next person must not see these chats.
      this.latest = null;
      const id = (this.deps.newId ?? newId)();
      this.awaitingReset = id;
      this.deps.dispatch({ type: "reset", id });
    }
    if (userId === null) return this.emit();
    this.startLoad();
  }

  /** Tell it the chats have changed (call it on every change of the list). */
  update(state: ChatsState): void {
    if (this.awaitingReset !== null) {
      // The reset has not reached the screen yet: this state still holds the previous person's chats.
      if (state.chats.length !== 1 || state.chats[0].id !== this.awaitingReset) return;
      this.awaitingReset = null;
    }
    this.latest = state;
    if (!this.active()) return;
    if (this.reconcile()) this.schedule();
    this.emit();
  }

  /** The tab is being hidden: send what is waiting now, without the wait. */
  flush(): void {
    if (!this.active()) return;
    this.reconcile();
    this.clear(this.saveTimer);
    this.saveTimer = null;
    for (const [id, body] of [...this.desired]) {
      if (this.inflight.has(id)) continue; // Its request is still out. It goes after that one.
      this.desired.delete(id);
      this.send(id, body, body === null || new TextEncoder().encode(body).length <= KEEPALIVE_MAX_BYTES);
    }
    this.emit();
  }

  /** Sends what is waiting and resolves once it has arrived, has failed, or SETTLE_LIMIT_MS is over. */
  settle(): Promise<void> {
    this.flush();
    if (this.currentStatus() !== "saving") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        this.clear(limit);
        this.waiting.delete(done);
        resolve();
      };
      const limit = this.deps.setTimeout(done, SETTLE_LIMIT_MS);
      this.waiting.add(done);
    });
  }

  /** Stops every timer and request, and forgets the person. A later `setUser` starts over. */
  dispose(): void {
    this.reset();
    this.user = null;
    this.latest = null;
    this.awaitingReset = null;
    this.emit();
  }

  // --- loading -------------------------------------------------------------------------------------------

  private startLoad(): void {
    const generation = this.generation;
    this.emit();
    const controller = this.controller();
    this.deps
      .fetch("/api/chats", { method: "GET", signal: controller.signal })
      .then(async (res) => {
        if (generation !== this.generation) return;
        if (res.status === 401) return this.signedOut();
        if (res.status !== 200) throw new Error("load failed");
        const body = (await res.json()) as { chats?: unknown };
        if (generation !== this.generation) return;
        if (!Array.isArray(body?.chats)) throw new Error("load failed");
        this.loadDone(body.chats);
      })
      .catch(() => {
        if (generation !== this.generation) return;
        this.loadFailures++;
        this.retryTimer = this.deps.setTimeout(() => {
          this.retryTimer = null;
          this.startLoad();
        }, retryDelay(this.loadFailures));
        this.emit();
      })
      .finally(() => this.controllers.delete(controller));
  }

  private loadDone(rows: unknown[]): void {
    const loaded: Chat[] = [];
    for (const row of rows) {
      const chat = fromSaved(row);
      if (chat === null) continue; // A broken or old row is left alone on the server and not shown.
      loaded.push(chat);
      this.remote.set(chat.id, jsonOf(chat, chat.id));
    }
    this.loaded = true;
    this.loadFailures = 0;
    // Open chats win over a saved chat with the same id, and chats open now are saved (by `reconcile`).
    const open = new Set((this.latest?.chats ?? []).map((chat) => this.serverIdOf(chat)));
    this.deps.dispatch({ type: "load", chats: loaded.filter((chat) => !open.has(chat.id)) });
    this.reconcile();
    this.schedule();
    this.emit();
  }

  // --- working out what to send ----------------------------------------------------------------------------

  private active(): boolean {
    return this.user !== null && this.loaded && !this.stopped;
  }

  /** The id this chat has on the server: its own, except FIRST_CHAT_ID once it has a fresh id. */
  private serverIdOf(chat: Chat): string {
    if (chat.id !== FIRST_CHAT_ID) return chat.id;
    return this.firstServerId ?? chat.id;
  }

  /** Compares the screen with what the server holds or will hold. True when a request is now needed. */
  private reconcile(): boolean {
    const state = this.latest;
    if (!state) return false;
    let changed = false;
    const present = new Set<string>();
    for (const chat of state.chats) {
      const working = chat.status === "working" || chat.updating;
      const content = hasContent(chat);
      if (chat.id === FIRST_CHAT_ID && this.firstServerId === null && (content || working)) {
        this.firstServerId = (this.deps.newId ?? newId)();
      }
      // Not saved yet, so there is nothing on the server to keep in step. (A saved chat that happens to be called
      // FIRST_CHAT_ID is not this one, and must not be deleted because this one is empty.)
      if (chat.id === FIRST_CHAT_ID && this.firstServerId === null) continue;
      const id = this.serverIdOf(chat);
      present.add(id);
      if (working) {
        // Never while a review is running. A save planned before it started is dropped, and the answer is saved.
        if (this.desired.delete(id)) changed = true;
        continue;
      }
      if (this.want(id, content ? jsonOf(chat, id) : null)) changed = true;
    }
    for (const id of this.present) {
      if (!present.has(id) && this.want(id, null)) changed = true; // Deleted on the screen.
    }
    this.present = present;
    return changed;
  }

  /** Sets what one chat should be on the server. True when that changed the plan. */
  private want(id: string, body: Body): boolean {
    const refusal = this.refused.get(id);
    if (refusal && body !== null && refusal.body === body) return false; // Told no for this very text already.
    if (refusal) this.refused.delete(id);
    // What the server holds, or will hold once the request that is out has finished.
    const base = this.inflight.has(id) ? this.inflight.get(id)! : (this.remote.get(id) ?? null);
    const before = this.desired.get(id);
    if (body === base) this.desired.delete(id);
    else this.desired.set(id, body);
    return this.desired.get(id) !== before || this.desired.has(id) !== (before !== undefined);
  }

  // --- sending -----------------------------------------------------------------------------------------------

  /** Waits SAVE_DELAY_MS from the last change. */
  private schedule(): void {
    this.clear(this.saveTimer);
    this.saveTimer = null;
    if (this.desired.size === 0) return;
    this.saveTimer = this.deps.setTimeout(() => {
      this.saveTimer = null;
      this.pump();
    }, SAVE_DELAY_MS);
  }

  /** Sends the next wish, if nothing is out and no retry is being waited for. */
  private pump(): void {
    if (!this.active() || this.retryTimer !== null || this.inflight.size > 0) return this.emit();
    const next = this.desired.entries().next();
    if (next.done) return this.emit();
    const [id, body] = next.value;
    this.desired.delete(id);
    this.send(id, body, false);
  }

  private send(id: string, body: Body, keepalive: boolean): void {
    const generation = this.generation;
    const controller = this.controller();
    this.inflight.set(id, body);
    const init: RequestInit = { signal: controller.signal, keepalive };
    if (body === null) init.method = "DELETE";
    else {
      init.method = "PUT";
      init.headers = { "Content-Type": "application/json" };
      init.body = `{"chat":${body}}`;
    }
    this.emit();
    this.deps
      .fetch(url(id), init)
      .then(
        (res) => res.status,
        () => 0, // No network.
      )
      .then((status) => {
        this.controllers.delete(controller);
        if (generation !== this.generation) return; // Someone else's answer, now.
        this.inflight.delete(id);
        this.answered(id, body, status);
      });
  }

  private answered(id: string, body: Body, status: number): void {
    if (status >= 200 && status < 300) {
      if (body === null) {
        this.remote.delete(id);
        // Room was made: a save that was refused as full may go through now.
        this.refused.forEach((refusal, key) => refusal.full && this.refused.delete(key));
        this.reconcile();
      } else this.remote.set(id, body);
      this.failures = 0;
      this.clear(this.retryTimer);
      this.retryTimer = null;
      return this.pump();
    }
    if (status === 401) return this.signedOut();
    if ([400, 403, 409, 413].includes(status)) {
      // Trying the same thing again cannot help. Wait for the chat to change (or, if full, for a delete).
      if (body !== null && !this.desired.has(id)) this.refused.set(id, { body, full: status === 409 });
      return this.pump();
    }
    // The server or the network failed: keep it, and try again later.
    if (!this.desired.has(id)) this.desired.set(id, body);
    this.failures++;
    this.clear(this.retryTimer);
    this.retryTimer = this.deps.setTimeout(() => {
      this.retryTimer = null;
      this.pump();
    }, retryDelay(this.failures));
    this.emit();
  }

  private signedOut(): void {
    this.stopped = true;
    this.stopWork();
    this.emit();
  }

  // --- helpers ---------------------------------------------------------------------------------------------

  private controller(): AbortController {
    const controller = new AbortController();
    this.controllers.add(controller);
    return controller;
  }

  private clear(timer: Timer | null): void {
    if (timer !== null) this.deps.clearTimeout(timer);
  }

  private stopWork(): void {
    this.clear(this.saveTimer);
    this.clear(this.retryTimer);
    this.saveTimer = null;
    this.retryTimer = null;
    this.controllers.forEach((controller) => controller.abort());
    this.controllers.clear();
    this.desired.clear();
    this.inflight.clear();
    this.generation++;
  }

  /** Forgets everything about the current person. */
  private reset(): void {
    this.stopWork();
    this.remote.clear();
    this.refused.clear();
    this.present.clear();
    this.firstServerId = null;
    this.loaded = false;
    this.stopped = false;
    this.failures = 0;
    this.loadFailures = 0;
  }

  private emit(): void {
    const next = this.currentStatus();
    if (next !== "saving") [...this.waiting].forEach((done) => done());
    if (next === this.status) return;
    this.status = next;
    this.deps.onStatus(next);
  }

  private currentStatus(): SaveStatus {
    if (this.user === null) return "guest";
    if (this.stopped) return "signed-out";
    if (this.retryTimer !== null) return "retrying";
    if (!this.loaded) return "loading";
    const refusals = [...this.refused.values()];
    if (refusals.some((refusal) => refusal.full)) return "full";
    if (this.desired.size > 0 || this.inflight.size > 0 || this.saveTimer !== null) return "saving";
    if (refusals.length > 0) return "refused";
    return "saved";
  }
}
