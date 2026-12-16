import { beforeEach, describe, expect, test } from "vitest";
import { EXPECTED_BAKERY } from "@/contract/expected";
import {
  FIRST_CHAT_ID,
  chatsReducer,
  emptyChat,
  initialChats,
  type Chat,
  type ChatsAction,
  type ChatsState,
} from "@/lib/chats";
import { fromSaved, toSaved, type SavedChat } from "@/lib/saved-chat";
import { KEEPALIVE_MAX_BYTES, SAVE_DELAY_MS, SETTLE_LIMIT_MS, SavedChatsSync, type SaveStatus } from "@/lib/saved-chats-sync";

// --- the world around the class: a clock, a server and a screen ------------------------------------------------

class Clock {
  now = 0;
  private next = 1;
  private timers = new Map<number, { at: number; run: () => void }>();
  setTimeout = (run: () => void, ms: number) => {
    const id = this.next++;
    this.timers.set(id, { at: this.now + ms, run });
    return id;
  };
  clearTimeout = (id: unknown) => void this.timers.delete(id as number);
  get pending() {
    return this.timers.size;
  }
  /** Moves time forward, running every timer that comes due, with the promises settled in between. */
  async tick(ms: number) {
    const end = this.now + ms;
    for (;;) {
      await settle();
      const due = [...this.timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.timers.delete(due[0]);
      this.now = Math.max(this.now, due[1].at);
      due[1].run();
    }
    this.now = end;
    await settle();
  }
}

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

interface Call {
  method: string;
  path: string;
  id: string | null;
  body: { chat: SavedChat } | null;
  keepalive: boolean;
  signal: AbortSignal | undefined;
}

/** A fake /api/chats for any number of users. */
class Server {
  calls: Call[] = [];
  /** user id -> chat id -> saved chat */
  data = new Map<string, Map<string, unknown>>();
  user: string | null = "u1";
  /** A function to decide the status of the next calls (default: fine). */
  fail: ((call: Call) => number | "network" | null) | null = null;
  /** While true, answers wait until `release()`. */
  hold = false;
  private waiting: Array<() => void> = [];
  limit = 100;
  inFlight = 0;
  maxInFlight = 0;

  chats(user = "u1") {
    if (!this.data.has(user)) this.data.set(user, new Map());
    return this.data.get(user)!;
  }

  release() {
    const waiting = this.waiting;
    this.waiting = [];
    waiting.forEach((go) => go());
  }

  fetch = async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const path = new URL(url, "http://x").pathname;
    const id = path === "/api/chats" ? null : decodeURIComponent(path.split("/").pop()!);
    const call: Call = {
      method,
      path,
      id,
      body: init.body ? JSON.parse(String(init.body)) : null,
      keepalive: init.keepalive === true,
      signal: init.signal ?? undefined,
    };
    this.calls.push(call);
    this.inFlight++;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    const user = this.user; // Who the cookie belongs to when the request is sent.
    try {
      if (this.hold) await new Promise<void>((go) => this.waiting.push(go));
      const failure = this.fail?.(call) ?? null;
      if (failure === "network") throw new TypeError("Failed to fetch");
      if (failure !== null) return { status: failure, json: async () => ({}) };
      if (user === null) return { status: 401, json: async () => ({}) };
      const mine = this.chats(user);
      if (method === "GET") return { status: 200, json: async () => ({ chats: [...mine.values()].reverse() }) };
      if (method === "DELETE") {
        mine.delete(id!);
        return { status: 204, json: async () => ({}) };
      }
      if (!mine.has(id!) && mine.size >= this.limit) return { status: 409, json: async () => ({}) };
      mine.set(id!, { ...call.body!.chat, id });
      return { status: 204, json: async () => ({}) };
    } finally {
      this.inFlight--;
    }
  };

  puts(id?: string) {
    return this.calls.filter((c) => c.method === "PUT" && (id === undefined || c.id === id));
  }
  deletes() {
    return this.calls.filter((c) => c.method === "DELETE");
  }
  gets() {
    return this.calls.filter((c) => c.method === "GET");
  }
  forget() {
    this.calls = [];
  }
}

/** The screen: the reducer, plus calling `update` after each change like the hook's effect does. */
class Screen {
  state: ChatsState = initialChats();
  statuses: SaveStatus[] = ["guest"];
  sync: SavedChatsSync;
  /** When true, a reset or load takes effect on the next `render()`, like React batching. */
  deferred = false;
  private queue: ChatsAction[] = [];
  private ids = 0;
  seenByUpdate: ChatsState[] = [];

  constructor(
    readonly clock: Clock,
    readonly server: Server,
    idPrefix = "id",
  ) {
    this.sync = new SavedChatsSync({
      fetch: server.fetch,
      setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout,
      dispatch: (action) => {
        this.queue.push(action);
        if (!this.deferred) this.render();
      },
      onStatus: (status) => this.statuses.push(status),
      newId: () => `${idPrefix}-${++this.ids}`,
    });
  }

  get status() {
    return this.statuses.at(-1)!;
  }
  get ids_() {
    return this.state.chats.map((c) => c.id);
  }

  /** Applies queued actions, then tells the sync, as the hook's effect would. */
  render() {
    for (const action of this.queue.splice(0)) this.state = chatsReducer(this.state, action);
    this.seenByUpdate.push(this.state);
    this.sync.update(this.state);
  }

  act(...actions: ChatsAction[]) {
    for (const action of actions) this.state = chatsReducer(this.state, action);
    this.render();
  }

  chat(id: string) {
    return this.state.chats.find((c) => c.id === id)!;
  }
  type(id: string, text: string) {
    this.act({ type: "setText", id, text });
  }
  /** Runs a whole review of `id`, as the screen does. */
  review(id: string, text: string) {
    this.act({ type: "setText", id, text }, { type: "send", id, token: `tok-${id}`, kind: "first" });
    this.act({ type: "answer", id, token: `tok-${id}`, outcome: { ok: true, result: { ...EXPECTED_BAKERY, original: text, points: [] } } });
  }
  login(user: string | null) {
    this.server.user = user;
    this.sync.setUser(user);
    this.render();
  }
}

/** A server-side chat, as the account would hold it. */
function saved(id: string, text: string): SavedChat {
  return toSaved({ ...emptyChat(id), text });
}

let clock: Clock;
let server: Server;
let screen: Screen;
beforeEach(() => {
  clock = new Clock();
  server = new Server();
  screen = new Screen(clock, server);
});

/** Logs in as u1 and lets the first load finish. */
async function loggedIn(existing: SavedChat[] = [], user = "u1") {
  for (const chat of existing) server.chats(user).set(chat.id, chat);
  screen.login(user);
  await clock.tick(0);
}

// --- tests ---------------------------------------------------------------------------------------------------------

describe("a guest", () => {
  test("never makes a request, however much they do", async () => {
    screen.type(FIRST_CHAT_ID, "Need a logo");
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    screen.act({ type: "new", id: "b" });
    screen.type("b", "more");
    screen.act({ type: "remove", id: "b", fallbackId: "z" });
    screen.sync.flush();
    await clock.tick(10 * 60_000);
    expect(server.calls).toEqual([]);
    expect(screen.status).toBe("guest");
    expect(clock.pending).toBe(0);
  });
});

describe("logging in", () => {
  test("loads the account's chats after the open ones, and says loading, then saved", async () => {
    screen.type(FIRST_CHAT_ID, "typed as a guest");
    await loggedIn([saved("old-1", "from last week"), saved("old-2", "from last month")]);
    expect(server.gets()).toHaveLength(1);
    expect(screen.statuses).toContain("loading");
    expect(screen.ids_.slice(0, 1)).toEqual([FIRST_CHAT_ID]);
    expect(screen.ids_).toEqual([FIRST_CHAT_ID, "old-2", "old-1"]);
    expect(screen.state.activeId).toBe(FIRST_CHAT_ID);
    expect(screen.chat("old-1").text).toBe("from last week");
  });

  test("the chats that were open as a guest are saved, under fresh ids for the first one", async () => {
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    screen.act({ type: "new", id: "b" });
    screen.type("b", "a second chat");
    await loggedIn();
    await clock.tick(SAVE_DELAY_MS);
    await clock.tick(0);
    expect(server.puts().map((c) => c.id).sort()).toEqual(["b", "id-1"]);
    expect(screen.status).toBe("saved");
  });

  test("an empty open chat is not saved", async () => {
    await loggedIn([saved("old", "x")]);
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
    expect(screen.status).toBe("saved");
  });

  test("a loaded chat that did not change is not saved again", async () => {
    await loggedIn([saved("old", "x")]);
    screen.act({ type: "open", id: "old" });
    screen.act({ type: "seen", id: "old" });
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
  });

  test("a saved chat with the same id as an open one: the open one stays and is saved over it", async () => {
    screen.type(FIRST_CHAT_ID, "something already typed");
    screen.act({ type: "new", id: "same" });
    screen.type("same", "what I typed just now");
    await loggedIn([saved("same", "old words"), saved("other", "o")]);
    expect(screen.chat("same").text).toBe("what I typed just now");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts("same")).toHaveLength(1);
    expect((server.chats().get("same") as SavedChat).text).toBe("what I typed just now");
  });

  test("a broken or old row is not shown, and is left alone on the server", async () => {
    server.chats().set("broken", { id: "broken", text: 5 });
    server.chats().set("good", saved("good", "fine"));
    screen.login("u1");
    await clock.tick(0);
    expect(screen.ids_).toEqual([FIRST_CHAT_ID, "good"]);
    await clock.tick(60_000);
    expect(server.deletes()).toEqual([]);
    expect(server.chats().has("broken")).toBe(true);
  });

  test("a failed load is tried again after 2, 4, 8 seconds and says retrying", async () => {
    server.fail = (call) => (call.method === "GET" ? 503 : null);
    screen.login("u1");
    await clock.tick(0);
    expect(screen.status).toBe("retrying");
    await clock.tick(1999);
    expect(server.gets()).toHaveLength(1);
    await clock.tick(1);
    expect(server.gets()).toHaveLength(2);
    await clock.tick(4000);
    expect(server.gets()).toHaveLength(3);
    await clock.tick(7999);
    expect(server.gets()).toHaveLength(3);
    await clock.tick(1);
    expect(server.gets()).toHaveLength(4);
    server.fail = null;
    await clock.tick(16_000);
    expect(screen.status).toBe("saved");
  });

  test("nothing is saved before the load has finished", async () => {
    server.hold = true;
    screen.login("u1");
    screen.type(FIRST_CHAT_ID, "typed while loading");
    await clock.tick(30_000);
    expect(server.calls.map((c) => c.method)).toEqual(["GET"]);
    expect(screen.status).toBe("loading");
    server.hold = false;
    server.release();
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(1);
  });

  test("401 on load: signed-out, and no more requests", async () => {
    server.user = null;
    screen.login(null);
    server.user = "u1";
    server.fail = () => 401;
    screen.sync.setUser("u1");
    await clock.tick(0);
    expect(screen.status).toBe("signed-out");
    screen.type(FIRST_CHAT_ID, "hello");
    await clock.tick(60_000);
    expect(server.calls.map((c) => c.method)).toEqual(["GET"]);
  });
});

describe("when it saves", () => {
  test("1.5 seconds after the last change, and a new change starts the wait again", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "N");
    await clock.tick(1000);
    screen.type(FIRST_CHAT_ID, "Ne");
    await clock.tick(1499);
    expect(server.puts()).toEqual([]);
    expect(screen.status).toBe("saving");
    await clock.tick(1);
    expect(server.puts()).toHaveLength(1);
    expect(server.puts()[0].body!.chat.text).toBe("Ne");
    await clock.tick(0);
    expect(screen.status).toBe("saved");
  });

  test("sends the chat in the saved shape, with a fresh id for the first chat and the same one every time", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "one");
    await clock.tick(SAVE_DELAY_MS);
    screen.type(FIRST_CHAT_ID, "two");
    await clock.tick(SAVE_DELAY_MS);
    const puts = server.puts();
    expect(puts.map((p) => p.id)).toEqual(["id-1", "id-1"]);
    expect(puts[0].id).not.toBe(FIRST_CHAT_ID);
    expect(puts[1].body!.chat).toEqual({ ...toSaved(screen.chat(FIRST_CHAT_ID)), id: "id-1" });
    expect(puts[1].path).toBe("/api/chats/id-1");
    expect(fromSaved(puts[1].body!.chat)).not.toBeNull();
  });

  test("FIRST_CHAT_ID never overwrites a chat saved earlier", async () => {
    await loggedIn([saved(FIRST_CHAT_ID, "last week's chat")]);
    // The saved chat has the same id as the open (empty) one, so the open one stays and the old words are not shown.
    screen.type(FIRST_CHAT_ID, "today's chat");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts(FIRST_CHAT_ID)).toEqual([]);
    expect((server.chats().get(FIRST_CHAT_ID) as SavedChat).text).toBe("last week's chat");
    expect(server.puts("id-1")).toHaveLength(1);
  });

  test("two tabs save their first chats under different ids", async () => {
    const other = new Screen(clock, server, "other-tab");
    await loggedIn();
    other.login("u1");
    await clock.tick(0);
    screen.type(FIRST_CHAT_ID, "tab one");
    other.type(FIRST_CHAT_ID, "tab two");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.chats().size).toBe(2);
    expect([...server.chats().keys()].sort()).toEqual(["id-1", "other-tab-1"]);
  });

  test("not while a review is running or a reply is being checked, and then it saves the answer", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "Need a website for my bakery");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(1);
    server.forget();

    screen.act({ type: "send", id: FIRST_CHAT_ID, token: "t", kind: "first" });
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
    screen.act({ type: "answer", id: FIRST_CHAT_ID, token: "t", outcome: { ok: true, result: { ...EXPECTED_BAKERY, original: "Need a website for my bakery", points: [] } } });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(1);
    expect(server.puts()[0].body!.chat.result).not.toBeNull();
    server.forget();

    screen.act({ type: "setReply", id: FIRST_CHAT_ID, text: "UPI only" }, { type: "send", id: FIRST_CHAT_ID, token: "r", kind: "reply" });
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
    expect(screen.chat(FIRST_CHAT_ID).updating).toBe(true);
  });

  test("a chat that is working does not hold back the others", async () => {
    await loggedIn();
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    screen.act({ type: "new", id: "b" });
    screen.type("b", "hello");
    screen.act({ type: "send", id: "b", token: "t", kind: "first" });
    screen.act({ type: "open", id: FIRST_CHAT_ID });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts().map((p) => p.id)).toEqual(["id-1"]);
  });

  test("only when the saved part changed: opening a chat or seeing a result sends nothing", async () => {
    await loggedIn();
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    await clock.tick(SAVE_DELAY_MS);
    server.forget();
    screen.act({ type: "new", id: "b" });
    screen.act({ type: "open", id: FIRST_CHAT_ID });
    screen.act({ type: "seen", id: FIRST_CHAT_ID });
    screen.render();
    await clock.tick(60_000);
    expect(server.calls).toEqual([]);
    screen.act({ type: "setTab", id: FIRST_CHAT_ID, tab: "brief" });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(1);
  });

  test("typing and then undoing it before the wait is over sends nothing", async () => {
    await loggedIn([saved("old", "same")]);
    screen.act({ type: "setText", id: "old", text: "changed" });
    screen.act({ type: "setText", id: "old", text: "same" });
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
  });

  test("a chat that was emptied is removed from the account, not saved empty", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "something");
    await clock.tick(SAVE_DELAY_MS);
    screen.type(FIRST_CHAT_ID, "");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(1);
    expect(server.deletes().map((d) => d.id)).toEqual(["id-1"]);
  });

  test("an empty chat is never saved", async () => {
    await loggedIn();
    screen.act({ type: "new", id: "b" });
    screen.type(FIRST_CHAT_ID, "   \n  ");
    await clock.tick(60_000);
    expect(server.puts()).toEqual([]);
  });

  test("one request at a time", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "chat a");
    for (const id of ["b", "c", "d"]) {
      screen.act({ type: "new", id });
      screen.type(id, `chat ${id}`);
      screen.act({ type: "send", id, token: "x", kind: "first" }, { type: "answer", id, token: "x", outcome: { ok: false, message: "m" } });
    }
    await clock.tick(SAVE_DELAY_MS);
    await clock.tick(1000);
    expect(server.puts()).toHaveLength(4);
    expect(server.maxInFlight).toBe(1);
  });
});

describe("when saving fails", () => {
  test("tries again after 2, 4, 8 … up to 60 seconds, says retrying, then saved", async () => {
    await loggedIn();
    server.fail = (c) => (c.method === "PUT" ? 503 : null);
    screen.type(FIRST_CHAT_ID, "keep me");
    await clock.tick(SAVE_DELAY_MS);
    const gaps: number[] = [];
    let last = clock.now;
    let seen = server.puts().length;
    expect(seen).toBe(1);
    expect(screen.status).toBe("retrying");
    for (let step = 0; step < 280_000; step += 100) {
      await clock.tick(100);
      if (server.puts().length > seen) {
        gaps.push(clock.now - last);
        last = clock.now;
        seen = server.puts().length;
      }
    }
    expect(gaps.slice(0, 7)).toEqual([2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
    server.fail = null;
    await clock.tick(60_000);
    expect(screen.status).toBe("saved");
    expect((server.chats().get("id-1") as SavedChat).text).toBe("keep me");
  });

  test("a network error is the same as a 5xx", async () => {
    await loggedIn();
    server.fail = (c) => (c.method === "PUT" ? "network" : null);
    screen.type(FIRST_CHAT_ID, "offline");
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.status).toBe("retrying");
    server.fail = null;
    await clock.tick(2000);
    expect(screen.status).toBe("saved");
    expect(server.chats().size).toBe(1);
  });

  test("429 is tried again later too", async () => {
    await loggedIn();
    let n = 0;
    server.fail = (c) => (c.method === "PUT" && n++ === 0 ? 429 : null);
    screen.type(FIRST_CHAT_ID, "busy");
    await clock.tick(SAVE_DELAY_MS + 2000);
    expect(server.puts()).toHaveLength(2);
    expect(screen.status).toBe("saved");
  });

  test("what is on screen when the retry comes is what is sent, and the success starts the count again", async () => {
    await loggedIn();
    server.fail = (c) => (c.method === "PUT" ? 500 : null);
    screen.type(FIRST_CHAT_ID, "first words");
    await clock.tick(SAVE_DELAY_MS);
    screen.type(FIRST_CHAT_ID, "first words and more");
    server.fail = null;
    await clock.tick(2000);
    expect((server.chats().get("id-1") as SavedChat).text).toBe("first words and more");
    // A new failure starts at 2 seconds again.
    server.fail = (c) => (c.method === "PUT" ? 500 : null);
    server.forget();
    screen.type(FIRST_CHAT_ID, "third");
    await clock.tick(SAVE_DELAY_MS);
    await clock.tick(1999);
    expect(server.puts()).toHaveLength(1);
    await clock.tick(1);
    expect(server.puts()).toHaveLength(2);
  });

  test("a failed save does not stop the others from waiting their turn in order", async () => {
    await loggedIn();
    server.fail = (c) => (c.method === "PUT" ? 500 : null);
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    await clock.tick(SAVE_DELAY_MS);
    server.fail = null;
    await clock.tick(2000);
    expect(server.chats().has("id-1")).toBe(true);
  });

  test("401 stops saving for good: signed-out, no more requests, no timers left", async () => {
    await loggedIn();
    server.fail = (c) => (c.method === "PUT" ? 401 : null);
    screen.type(FIRST_CHAT_ID, "hello");
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.status).toBe("signed-out");
    server.forget();
    screen.type(FIRST_CHAT_ID, "hello again");
    screen.sync.flush();
    await clock.tick(5 * 60_000);
    expect(server.calls).toEqual([]);
    expect(clock.pending).toBe(0);
    expect(screen.status).toBe("signed-out");
  });

  test("409 says full, does not try the same chat again, and recovers when a chat is deleted", async () => {
    server.limit = 2;
    await loggedIn([saved("a", "a"), saved("b", "b")]);
    screen.type(FIRST_CHAT_ID, "the third one");
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.status).toBe("full");
    expect(server.puts()).toHaveLength(1);
    screen.act({ type: "open", id: "a" });
    screen.render();
    await clock.tick(5 * 60_000);
    expect(server.puts()).toHaveLength(1); // not again and again
    // Deleting one makes room, and the refused chat goes through.
    screen.act({ type: "remove", id: "b", fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS);
    await clock.tick(SAVE_DELAY_MS);
    expect(server.deletes().map((d) => d.id)).toEqual(["b"]);
    expect(server.chats().has("id-1")).toBe(true);
    expect(screen.status).toBe("saved");
  });

  test("a chat the server refused changes: it is tried again", async () => {
    server.limit = 1;
    await loggedIn([saved("a", "a")]);
    screen.type(FIRST_CHAT_ID, "one");
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.status).toBe("full");
    screen.type(FIRST_CHAT_ID, "one two");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()).toHaveLength(2);
  });

  test("a 400 or 413 is not retried and does not block other chats", async () => {
    await loggedIn();
    server.fail = (c) => (c.id === "id-1" ? 413 : null);
    screen.type(FIRST_CHAT_ID, "too big");
    screen.act({ type: "new", id: "b" });
    screen.type("b", "fine");
    await clock.tick(SAVE_DELAY_MS);
    await clock.tick(5 * 60_000);
    expect(server.puts("id-1")).toHaveLength(1);
    expect(server.chats().has("b")).toBe(true);
    // Not "saved": one of them is not, and the screen must say so.
    expect(screen.status).toBe("refused");
  });
});

describe("deleting", () => {
  test("a deleted chat is deleted on the server", async () => {
    await loggedIn([saved("old", "x"), saved("keep", "y")]);
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.deletes().map((d) => d.id)).toEqual(["old"]);
    expect(server.chats().has("old")).toBe(false);
    expect(server.chats().has("keep")).toBe(true);
  });

  test("a chat that was never saved is not deleted on the server", async () => {
    await loggedIn();
    screen.act({ type: "new", id: "b" });
    screen.type("b", "never saved");
    screen.act({ type: "remove", id: "b", fallbackId: "z" });
    await clock.tick(60_000);
    expect(server.calls.map((c) => c.method)).toEqual(["GET"]);
  });

  test("deleting the first chat deletes the fresh id it was saved under", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "mine");
    await clock.tick(SAVE_DELAY_MS);
    screen.act({ type: "remove", id: FIRST_CHAT_ID, fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.deletes().map((d) => d.id)).toEqual(["id-1"]);
    expect(server.chats().size).toBe(0);
  });

  test("Undo saves it again", async () => {
    await loggedIn([saved("old", "words")]);
    const chat = screen.chat("old");
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS);
    screen.act({ type: "restore", chat, index: 1, wasActive: false });
    await clock.tick(SAVE_DELAY_MS);
    expect(server.calls.map((c) => c.method)).toEqual(["GET", "DELETE", "PUT"]);
    expect((server.chats().get("old") as SavedChat).text).toBe("words");
  });

  test("Undo before the delete was sent: nothing is deleted, the chat stays", async () => {
    await loggedIn([saved("old", "words")]);
    const chat = screen.chat("old");
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    await clock.tick(500);
    screen.act({ type: "restore", chat, index: 1, wasActive: false });
    await clock.tick(60_000);
    expect(server.deletes()).toEqual([]);
    expect(server.puts()).toEqual([]);
    expect(server.chats().has("old")).toBe(true);
  });

  test("Undo while the delete is still on its way: the save goes after the delete, never before", async () => {
    await loggedIn([saved("old", "words")]);
    const chat = screen.chat("old");
    server.hold = true;
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS); // the DELETE is now out and waiting
    expect(server.deletes()).toHaveLength(1);
    screen.act({ type: "restore", chat, index: 1, wasActive: false });
    await clock.tick(SAVE_DELAY_MS + 5000);
    expect(server.puts()).toEqual([]); // waits for the delete to finish
    server.hold = false;
    server.release();
    await clock.tick(SAVE_DELAY_MS);
    expect(server.calls.map((c) => c.method)).toEqual(["GET", "DELETE", "PUT"]);
    expect(server.maxInFlight).toBe(1);
    expect((server.chats().get("old") as SavedChat).text).toBe("words");
  });

  test("a failed delete is tried again", async () => {
    await loggedIn([saved("old", "x")]);
    server.fail = (c) => (c.method === "DELETE" ? 500 : null);
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.status).toBe("retrying");
    server.fail = null;
    await clock.tick(2000);
    expect(server.chats().has("old")).toBe(false);
  });
});

describe("logging out and switching people", () => {
  test("logging out clears the screen and stops every timer and request", async () => {
    await loggedIn([saved("old", "secret words")]);
    screen.type(FIRST_CHAT_ID, "typing when I left");
    server.fail = (c) => (c.method === "PUT" ? 500 : null);
    screen.act({ type: "open", id: "old" });
    screen.type("old", "changed");
    await clock.tick(SAVE_DELAY_MS); // a failed save, with a retry timer waiting
    screen.type("old", "changed again"); // and a save timer too
    expect(clock.pending).toBeGreaterThan(0);
    server.forget();
    screen.login(null);
    expect(screen.state.chats).toHaveLength(1);
    expect(screen.state.chats[0]).toEqual(emptyChat(screen.state.activeId));
    expect(screen.state.chats[0].id).not.toBe(FIRST_CHAT_ID);
    expect(JSON.stringify(screen.state)).not.toContain("secret words");
    expect(clock.pending).toBe(0);
    expect(screen.status).toBe("guest");
    await clock.tick(5 * 60_000);
    expect(server.calls).toEqual([]);
  });

  test("an answer for a request that was out when they logged out is ignored", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "mine");
    server.hold = true;
    await clock.tick(SAVE_DELAY_MS); // PUT out
    screen.login(null);
    server.hold = false;
    server.release();
    await clock.tick(60_000);
    expect(screen.status).toBe("guest");
    expect(server.calls.filter((c) => c.method !== "GET")).toHaveLength(1);
    expect(clock.pending).toBe(0);
  });

  test("the request that was out is aborted", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "mine");
    server.hold = true;
    await clock.tick(SAVE_DELAY_MS);
    const call = server.puts()[0];
    expect(call.signal!.aborted).toBe(false);
    screen.login(null);
    expect(call.signal!.aborted).toBe(true);
  });

  test("a late load for the previous person is ignored", async () => {
    server.chats("u1").set("a-chat", saved("a-chat", "A's private words"));
    server.chats("u2").set("b-chat", saved("b-chat", "B's words"));
    server.hold = true;
    screen.login("u1");
    await clock.tick(0);
    expect(server.gets()).toHaveLength(1);
    // Logs out and B logs in before A's answer arrives.
    screen.login(null);
    screen.login("u2");
    await clock.tick(0);
    server.hold = false;
    server.release();
    await clock.tick(SAVE_DELAY_MS);
    expect(screen.ids_).not.toContain("a-chat");
    expect(JSON.stringify(screen.state)).not.toContain("A's private words");
    expect(screen.ids_).toContain("b-chat");
    expect(screen.status).toBe("saved");
  });

  test("a different person logging in on the same screen: the old person's chats are gone and never saved to the new account", async () => {
    await loggedIn([saved("a-chat", "A's private words")]);
    screen.act({ type: "open", id: "a-chat" });
    screen.type("a-chat", "A edited just now");
    server.forget();
    server.chats("u2").set("b-chat", saved("b-chat", "B's words"));
    server.user = "u2";
    screen.sync.setUser("u2");
    screen.render();
    await clock.tick(SAVE_DELAY_MS * 3);
    expect(JSON.stringify(screen.state)).not.toContain("A's private words");
    expect(screen.ids_).toEqual([screen.state.activeId, "b-chat"]);
    expect(server.puts()).toEqual([]);
    expect(server.deletes()).toEqual([]);
    expect(server.chats("u2").size).toBe(1);
    expect(server.chats("u1").size).toBe(1);
  });

  test("the same, when the screen still shows the old chats for a moment after the switch", async () => {
    screen.deferred = true; // React applies the reset on the next render, and an effect may still see the old state
    await loggedIn([saved("a-chat", "A's private words")]);
    screen.render();
    screen.act({ type: "open", id: "a-chat" });
    screen.type("a-chat", "A edited just now");
    server.forget();
    const stale = screen.state;
    server.user = "u2";
    server.chats("u2").set("b-chat", saved("b-chat", "B"));
    screen.sync.setUser("u2");
    screen.sync.update(stale); // an effect with the old state, before the reset has been applied
    await clock.tick(SAVE_DELAY_MS * 3);
    screen.render(); // now the reset and B's chats arrive
    await clock.tick(SAVE_DELAY_MS * 3);
    expect(server.puts()).toEqual([]);
    expect(server.chats("u2").size).toBe(1);
    expect(JSON.stringify(screen.state)).not.toContain("A's private words");
  });

  test("the first chat's fresh id is not carried over to the next person", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "A's");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.puts()[0].id).toBe("id-1");
    screen.login(null);
    await loggedIn([], "u2");
    screen.type(FIRST_CHAT_ID, "B's");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.chats("u2").size).toBe(0); // the first chat was reset away, so nothing of B's typing exists under A's id
    screen.type(screen.state.activeId, "B's");
    await clock.tick(SAVE_DELAY_MS);
    expect(server.chats("u2").size).toBe(1);
    expect(server.chats("u1").size).toBe(1);
  });

  test("logging in again as a guest keeps the chats: dispose then setUser works (React strict mode)", async () => {
    screen.type(FIRST_CHAT_ID, "guest chat");
    screen.sync.setUser("u1");
    screen.sync.dispose();
    screen.sync.setUser("u1");
    screen.render();
    await clock.tick(SAVE_DELAY_MS * 2);
    expect(screen.chat(FIRST_CHAT_ID).text).toBe("guest chat");
    expect(server.puts()).toHaveLength(1);
    expect(screen.status).toBe("saved");
  });

  test("dispose stops every timer and request", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "x");
    server.hold = true;
    await clock.tick(SAVE_DELAY_MS);
    screen.type(FIRST_CHAT_ID, "xy");
    screen.sync.dispose();
    expect(clock.pending).toBe(0);
    expect(server.puts()[0].signal!.aborted).toBe(true);
    server.hold = false;
    server.release();
    await clock.tick(60_000);
    expect(server.puts()).toHaveLength(1);
  });
});

describe("when the tab is hidden", () => {
  test("sends what is waiting at once, with keepalive", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "just typed");
    screen.sync.flush();
    await clock.tick(0);
    expect(server.puts()).toHaveLength(1);
    expect(server.puts()[0].keepalive).toBe(true);
    expect(server.chats().size).toBe(1);
    await clock.tick(60_000);
    expect(server.puts()).toHaveLength(1); // the wait was cancelled, not run again
    expect(screen.status).toBe("saved");
  });

  test("a delete waiting is sent too", async () => {
    await loggedIn([saved("old", "x")]);
    screen.act({ type: "remove", id: "old", fallbackId: "z" });
    screen.sync.flush();
    await clock.tick(0);
    expect(server.deletes()).toHaveLength(1);
    expect(server.deletes()[0].keepalive).toBe(true);
  });

  test("a chat too big for keepalive is still sent, but without it", async () => {
    await loggedIn();
    // A reviewed chat that also holds a long reply: the text, the turn, the result's original and the reply all count.
    screen.review(FIRST_CHAT_ID, "x".repeat(20_000));
    screen.act({ type: "setReply", id: FIRST_CHAT_ID, text: "y".repeat(20_000) });
    expect(JSON.stringify(toSaved(screen.chat(FIRST_CHAT_ID))).length).toBeGreaterThan(KEEPALIVE_MAX_BYTES);
    screen.sync.flush();
    await clock.tick(0);
    expect(server.puts()).toHaveLength(1);
    expect(server.puts()[0].keepalive).toBe(false);
  });

  test("sends several chats together, but not over one that is already on its way", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "one");
    server.hold = true;
    await clock.tick(SAVE_DELAY_MS); // id-1 is out
    screen.type(FIRST_CHAT_ID, "one more");
    screen.act({ type: "new", id: "b" });
    screen.type("b", "two");
    screen.sync.flush();
    await clock.tick(0);
    const sent = server.puts().map((p) => p.id);
    expect(sent).toEqual(["id-1", "b"]); // not id-1 twice
    server.hold = false;
    server.release();
    await clock.tick(SAVE_DELAY_MS);
    expect((server.chats().get("id-1") as SavedChat).text).toBe("one more");
    expect(server.chats().has("b")).toBe(true);
  });

  test("does nothing for a guest, before the load, or after 401", async () => {
    screen.type(FIRST_CHAT_ID, "guest");
    screen.sync.flush();
    server.hold = true;
    screen.login("u1");
    screen.sync.flush();
    await clock.tick(0);
    expect(server.calls.map((c) => c.method)).toEqual(["GET"]);
  });
});

describe("just before logging out (settle)", () => {
  /** Calls settle and says whether it has finished. */
  function settling() {
    const state = { done: false };
    void screen.sync.settle().then(() => (state.done = true));
    return state;
  }

  test("sends the last edit at once and waits until it has arrived", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "typed a moment ago");
    server.hold = true;
    const state = settling();
    await clock.tick(0);
    expect(server.puts()).toHaveLength(1);
    expect(state.done).toBe(false);
    server.release();
    await clock.tick(0);
    expect(state.done).toBe(true);
    expect((server.chats().get("id-1") as SavedChat).text).toBe("typed a moment ago");
    expect(clock.pending).toBe(0);
  });

  test("waits for an edit that comes behind a save already on its way", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "one");
    server.hold = true;
    await clock.tick(SAVE_DELAY_MS);
    screen.type(FIRST_CHAT_ID, "two");
    const state = settling();
    await clock.tick(0);
    server.hold = false;
    server.release();
    await clock.tick(0);
    expect(state.done).toBe(true);
    expect((server.chats().get("id-1") as SavedChat).text).toBe("two");
  });

  test("does not wait for a guest, when all is saved, or when saving fails", async () => {
    const guest = settling();
    await clock.tick(0);
    expect(guest.done).toBe(true);
    await loggedIn();
    const saved = settling();
    await clock.tick(0);
    expect(saved.done).toBe(true);
    server.fail = () => "network";
    screen.type(FIRST_CHAT_ID, "offline");
    const failing = settling();
    await clock.tick(0);
    expect(failing.done).toBe(true);
    expect(screen.status).toBe("retrying");
  });

  test("a server that never answers holds nobody longer than the limit", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "slow");
    server.hold = true;
    const state = settling();
    await clock.tick(SETTLE_LIMIT_MS - 1);
    expect(state.done).toBe(false);
    await clock.tick(1);
    expect(state.done).toBe(true);
  });
});

describe("what it sends", () => {
  test("only the saved parts: no pending request, errors or updating", async () => {
    await loggedIn();
    screen.review(FIRST_CHAT_ID, "Need a website for my bakery");
    await clock.tick(SAVE_DELAY_MS);
    const sent = server.puts()[0].body!;
    expect(Object.keys(sent)).toEqual(["chat"]);
    expect(Object.keys(sent.chat).sort()).toEqual(["draft", "id", "reply", "result", "tab", "text", "turns"]);
  });

  test("a chat is put at /api/chats/{id} with the id encoded", async () => {
    await loggedIn();
    screen.type(FIRST_CHAT_ID, "first");
    screen.act({ type: "new", id: "weird id/with?chars" });
    screen.type("weird id/with?chars", "x");
    await clock.tick(SAVE_DELAY_MS);
    const put = server.puts("weird id/with?chars");
    expect(put).toHaveLength(1);
    expect(put[0].path).toBe("/api/chats/weird%20id%2Fwith%3Fchars");
  });

  test("a loaded chat that goes through a save comes back the same (round trip)", async () => {
    const result = { ...EXPECTED_BAKERY, original: "Need a website for my bakery", points: [] };
    screen.review(FIRST_CHAT_ID, result.original);
    await loggedIn();
    await clock.tick(SAVE_DELAY_MS);
    const back = fromSaved(server.chats().get("id-1")) as Chat;
    expect(back.status).toBe("done");
    expect(back.result!.original).toBe(result.original);
  });
});
