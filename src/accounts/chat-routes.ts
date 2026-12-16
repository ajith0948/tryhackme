/**
 * The chats API (docs/ACCOUNTS.md, "The chats API"). Everything it needs from outside is passed in, so the unit
 * tests use fakes and the route files join the real parts. Never log a request body: it holds the client's text.
 */
import { open, seal } from "@/accounts/chat-crypto";
import type { ChatStore } from "@/accounts/chat-store";
import { CHAT_ID, savedChatSchema, type SavedChat } from "@/lib/saved-chat";

/** What one PUT may carry, counted in bytes actually read, not from the Content-Length header alone. */
export const MAX_BODY_BYTES = 400 * 1024;

export interface ChatRoutesDeps {
  /** The logged-in user, read from the session in the database. Null when not logged in. */
  user: (request: Request) => Promise<{ id: string } | null>;
  store: ChatStore;
  /** false while accounts are not set up. */
  ready: () => boolean;
  /** Counts one request for this user. false when over the limit. */
  allow: (userId: string) => Promise<boolean> | boolean;
  /** The origins that are our own site. */
  ownOrigin: (request: Request) => string[];
}

export interface ChatRoutes {
  list(request: Request): Promise<Response>;
  put(request: Request, id: string): Promise<Response>;
  remove(request: Request, id: string): Promise<Response>;
}

const NO_STORE = { "Cache-Control": "no-store" };

function empty(status: 204): Response {
  return new Response(null, { status, headers: NO_STORE });
}

function fail(status: number, message: string, extra: Record<string, string> = {}): Response {
  return Response.json({ error: message }, { status, headers: { ...NO_STORE, ...extra } });
}

/** The body as text, or null when it is over `limit` bytes. Stops reading at the limit. */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

export function createChatRoutes(deps: ChatRoutesDeps): ChatRoutes {
  /** Everything every route checks first. A Response means "stop here". */
  async function gate(request: Request, changes: boolean): Promise<Response | { userId: string }> {
    if (!deps.ready()) return fail(503, "Saved chats are not set up.");
    // A page on another site could make the browser send these cookies. Only our own pages may change chats.
    if (changes) {
      const origin = request.headers.get("origin");
      if (origin === null || !deps.ownOrigin(request).includes(origin)) return fail(403, "Not allowed.");
    }
    let user: { id: string } | null;
    try {
      user = await deps.user(request);
    } catch (error) {
      // The session lookup needs the database. Say "try later", not "log in", so the screen keeps what it has.
      console.error("chats: session lookup failed", (error as { code?: string }).code ?? "unknown");
      return fail(503, "Saved chats are not available right now.");
    }
    if (!user) return fail(401, "Log in to use saved chats.");
    if (!(await deps.allow(user.id))) return fail(429, "Too many requests. Please wait a moment.", { "Retry-After": "60" });
    return { userId: user.id };
  }

  /** Runs a store call. Any failure is a plain 503, without logging more than the error's code. */
  async function guarded(work: () => Promise<Response>): Promise<Response> {
    try {
      return await work();
    } catch (error) {
      console.error("chats: store failed", (error as { code?: string }).code ?? "unknown");
      return fail(503, "Saved chats are not available right now.");
    }
  }

  return {
    async list(request) {
      const checked = await gate(request, false);
      if (checked instanceof Response) return checked;
      const { userId } = checked;
      return guarded(async () => {
        const chats: SavedChat[] = [];
        for (const row of await deps.store.list(userId)) {
          // A row that cannot be opened (wrong key, edited, old format) is skipped, not an error.
          const text = open(userId, row.id, row.data);
          if (text === null) continue;
          let value: unknown;
          try {
            value = JSON.parse(text);
          } catch {
            continue;
          }
          const parsed = savedChatSchema.safeParse(value);
          if (parsed.success) chats.push({ ...parsed.data, id: row.id });
        }
        return Response.json({ chats }, { headers: NO_STORE });
      });
    },

    async put(request, id) {
      const checked = await gate(request, true);
      if (checked instanceof Response) return checked;
      const { userId } = checked;
      if (!CHAT_ID.test(id)) return fail(400, "That chat id is not valid.");

      const raw = await readLimited(request, MAX_BODY_BYTES).catch(() => "");
      if (raw === null) return fail(413, "That chat is too big to save.");
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return fail(400, "That is not a chat.");
      }
      // The id in the address wins over the one in the body.
      const chat = (body as { chat?: unknown } | null)?.chat;
      const parsed = savedChatSchema.safeParse(
        typeof chat === "object" && chat !== null ? { ...(chat as object), id } : chat,
      );
      if (!parsed.success) return fail(400, "That is not a chat.");

      return guarded(async () => {
        const result = await deps.store.put(userId, id, seal(userId, id, JSON.stringify(parsed.data)));
        if (result === "full") return fail(409, "You have 100 saved chats. Delete one to save another.");
        if (result === "no-user") return fail(401, "Log in to use saved chats.");
        return empty(204);
      });
    },

    async remove(request, id) {
      const checked = await gate(request, true);
      if (checked instanceof Response) return checked;
      if (!CHAT_ID.test(id)) return fail(400, "That chat id is not valid.");
      return guarded(async () => {
        await deps.store.remove(checked.userId, id);
        return empty(204);
      });
    },
  };
}
