import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { open, seal } from "@/accounts/chat-crypto";
import { MAX_BODY_BYTES, createChatRoutes, type ChatRoutes } from "@/accounts/chat-routes";
import { MAX_CHATS, type ChatStore, type PutResult, type StoredChat } from "@/accounts/chat-store";
import { EXPECTED_BAKERY } from "@/contract/expected";
import { FIRST_CHAT_ID, chatsReducer, initialChats } from "@/lib/chats";
import { toSaved, type SavedChat } from "@/lib/saved-chat";

const ORIGIN = "http://localhost:3000";
const savedEnv = process.env.CHATS_KEY;
beforeAll(() => {
  process.env.CHATS_KEY = randomBytes(32).toString("base64");
});
afterAll(() => {
  if (savedEnv === undefined) delete process.env.CHATS_KEY;
  else process.env.CHATS_KEY = savedEnv;
});

/** A reviewed chat, the way the screen saves it. */
function chat(id = "c1", text = "Need a website for my bakery."): SavedChat {
  let state = chatsReducer(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text });
  state = chatsReducer(state, { type: "send", id: FIRST_CHAT_ID, token: "t", kind: "first" });
  state = chatsReducer(state, { type: "answer", id: FIRST_CHAT_ID, token: "t", outcome: { ok: true, result: { ...EXPECTED_BAKERY, original: text, points: [] } } });
  return { ...toSaved(state.chats[0]), id };
}

/** An in-memory store with the same rules as the real one. */
function memoryStore() {
  const rows = new Map<string, StoredChat[]>();
  const store: ChatStore & { rows: typeof rows } = {
    rows,
    async list(userId) {
      return [...(rows.get(userId) ?? [])].reverse().slice(0, MAX_CHATS);
    },
    async put(userId, id, data): Promise<PutResult> {
      const mine = rows.get(userId) ?? [];
      const at = mine.findIndex((r) => r.id === id);
      if (at >= 0) mine[at] = { id, data };
      else if (mine.length >= MAX_CHATS) return "full";
      else mine.push({ id, data });
      rows.set(userId, mine);
      return "ok";
    },
    async remove(userId, id) {
      rows.set(userId, (rows.get(userId) ?? []).filter((r) => r.id !== id));
    },
  };
  return store;
}

interface Setup {
  routes: ChatRoutes;
  store: ReturnType<typeof memoryStore>;
  /** Who is logged in. */
  as: { current: string | null };
  ready: { current: boolean };
  allowed: { current: boolean };
}

function setup(): Setup {
  const store = memoryStore();
  const as = { current: "u1" as string | null };
  const ready = { current: true };
  const allowed = { current: true };
  const routes = createChatRoutes({
    user: async () => (as.current ? { id: as.current } : null),
    store,
    ready: () => ready.current,
    allow: () => allowed.current,
    ownOrigin: () => [ORIGIN],
  });
  return { routes, store, as, ready, allowed };
}

const req = (method: string, body?: BodyInit | null, headers: Record<string, string> = { Origin: ORIGIN }) =>
  new Request(`${ORIGIN}/api/chats/x`, { method, body, headers });
const put = (body: unknown, headers?: Record<string, string>) => req("PUT", JSON.stringify(body), headers);

let s: Setup;
beforeEach(() => {
  s = setup();
});

describe("every route", () => {
  test("every answer says no-store", async () => {
    const answers = [
      await s.routes.list(req("GET", null, {})),
      await s.routes.put(put({ chat: chat() }), "c1"),
      await s.routes.put(put({ nope: 1 }), "c1"),
      await s.routes.remove(req("DELETE"), "c1"),
      await s.routes.remove(req("DELETE", null, {}), "c1"),
    ];
    s.as.current = null;
    answers.push(await s.routes.list(req("GET", null, {})));
    s.ready.current = false;
    answers.push(await s.routes.list(req("GET", null, {})));
    for (const answer of answers) expect(answer.headers.get("cache-control")).toBe("no-store");
  });

  test("503 while accounts are not set up, before anything else", async () => {
    s.ready.current = false;
    s.as.current = null;
    expect((await s.routes.list(req("GET", null, {}))).status).toBe(503);
    expect((await s.routes.put(put({ chat: chat() }), "c1")).status).toBe(503);
    expect((await s.routes.remove(req("DELETE"), "c1")).status).toBe(503);
  });

  test("401 when not logged in", async () => {
    s.as.current = null;
    expect((await s.routes.list(req("GET", null, {}))).status).toBe(401);
    expect((await s.routes.put(put({ chat: chat() }), "c1")).status).toBe(401);
    expect((await s.routes.remove(req("DELETE"), "c1")).status).toBe(401);
    expect(s.store.rows.size).toBe(0);
  });

  test("429 over the limit, with a Retry-After", async () => {
    s.allowed.current = false;
    const answer = await s.routes.list(req("GET", null, {}));
    expect(answer.status).toBe(429);
    expect(answer.headers.get("retry-after")).toBe("60");
  });

  test("a store failure is a plain 503 and logs no text", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    s.store.list = async () => {
      throw Object.assign(new Error("connection to my-secret-text refused"), { code: "ECONNREFUSED" });
    };
    const answer = await s.routes.list(req("GET", null, {}));
    expect(answer.status).toBe(503);
    expect(JSON.stringify(error.mock.calls)).not.toContain("my-secret-text");
    error.mockRestore();
  });

  test("when the session cannot be read the answer is 503, not 401 (so the screen does not think it was logged out)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const routes = createChatRoutes({
      user: async () => {
        throw new Error("database down");
      },
      store: s.store,
      ready: () => true,
      allow: () => true,
      ownOrigin: () => [ORIGIN],
    });
    expect((await routes.list(req("GET", null, {}))).status).toBe(503);
    expect((await routes.put(put({ chat: chat() }), "c1")).status).toBe(503);
    expect((await routes.remove(req("DELETE"), "c1")).status).toBe(503);
    error.mockRestore();
  });
});

describe("PUT", () => {
  test("saves the chat encrypted: 204, and nothing readable in the stored data", async () => {
    const answer = await s.routes.put(put({ chat: chat("c1", "Need a website for my bakery in Pune.") }), "c1");
    expect(answer.status).toBe(204);
    const [row] = s.store.rows.get("u1")!;
    expect(row.id).toBe("c1");
    expect(row.data.startsWith("v1.")).toBe(true);
    expect(row.data).not.toContain("bakery");
    expect(Buffer.from(row.data.split(".")[3], "base64url").toString("utf8")).not.toContain("bakery");
    expect(JSON.parse(open("u1", "c1", row.data)!).text).toContain("Pune");
  });

  test("the id in the address wins over the one in the body", async () => {
    await s.routes.put(put({ chat: chat("someone-else") }), "mine");
    const [row] = s.store.rows.get("u1")!;
    expect(row.id).toBe("mine");
    expect(JSON.parse(open("u1", "mine", row.data)!).id).toBe("mine");
    expect(open("u1", "someone-else", row.data)).toBeNull();
  });

  test("a body without an id, or with a bad one, still saves under the address id", async () => {
    const noId: Partial<ReturnType<typeof chat>> = chat();
    delete noId.id;
    expect((await s.routes.put(put({ chat: noId }), "c9")).status).toBe(204);
    expect((await s.routes.put(put({ chat: { ...chat(), id: "../../x" } }), "c8")).status).toBe(204);
    expect(s.store.rows.get("u1")!.map((r) => r.id)).toEqual(["c9", "c8"]);
  });

  test("saving again replaces", async () => {
    await s.routes.put(put({ chat: chat("c1", "first version") }), "c1");
    await s.routes.put(put({ chat: chat("c1", "second version") }), "c1");
    expect(s.store.rows.get("u1")).toHaveLength(1);
    const list = await (await s.routes.list(req("GET", null, {}))).json();
    expect(list.chats[0].text).toBe("second version");
  });

  test.each(["", "x".repeat(65), "a b", "a.b", "..", "a%2Fb"])("a bad address id %j is 400", async (id) => {
    expect((await s.routes.put(put({ chat: chat() }), id)).status).toBe(400);
    expect((await s.routes.remove(req("DELETE"), id)).status).toBe(400);
  });

  test.each([
    ["not JSON", "{nope"],
    ["empty", ""],
    ["null", "null"],
    ["an array", "[]"],
    ["no chat", "{}"],
    ["chat is a string", '{"chat":"hi"}'],
    ["chat is the wrong shape", '{"chat":{"id":"c1","text":5}}'],
  ])("%s is 400 and stores nothing", async (_name, body) => {
    expect((await s.routes.put(req("PUT", body), "c1")).status).toBe(400);
    expect(s.store.rows.size).toBe(0);
  });

  test("a chat with a quote that does not match its text is 400", async () => {
    const bad = chat();
    bad.result!.points = [{ ...EXPECTED_BAKERY.points[0], quote: { text: "not there", start: 0, end: 9 } }];
    expect((await s.routes.put(put({ chat: bad }), "c1")).status).toBe(400);
  });

  test("413 over 400 KB, counted from the bytes read", async () => {
    const big = JSON.stringify({ chat: chat(), padding: "x".repeat(MAX_BODY_BYTES) });
    expect((await s.routes.put(req("PUT", big), "c1")).status).toBe(413);
    expect(s.store.rows.size).toBe(0);
  });

  test("413 even when the Content-Length header lies or is missing", async () => {
    const chunk = new TextEncoder().encode("x".repeat(64 * 1024));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ > 20) return controller.close(); // 20 x 64 KB = 1.3 MB
        controller.enqueue(chunk);
      },
    });
    const request = new Request(`${ORIGIN}/api/chats/x`, {
      method: "PUT",
      body: stream,
      headers: { Origin: ORIGIN, "Content-Length": "100" },
      duplex: "half",
    } as RequestInit);
    expect((await s.routes.put(request, "c1")).status).toBe(413);
    // It stopped reading soon after the limit, not at the end of the stream.
    expect(sent).toBeLessThan(15);
  });

  test("a body just under the limit is read", async () => {
    const body = JSON.stringify({ chat: chat(), padding: "x".repeat(MAX_BODY_BYTES - 200_000) });
    expect((await s.routes.put(req("PUT", body), "c1")).status).toBe(204);
  });

  test("409 when the user already has 100 chats, but an existing chat can still be saved", async () => {
    for (let i = 0; i < MAX_CHATS; i++) expect((await s.routes.put(put({ chat: chat() }), `c${i}`)).status).toBe(204);
    expect((await s.routes.put(put({ chat: chat() }), "one-more")).status).toBe(409);
    expect(s.store.rows.get("u1")).toHaveLength(MAX_CHATS);
    expect((await s.routes.put(put({ chat: chat("c5", "changed") }), "c5")).status).toBe(204);
    expect((await s.routes.remove(req("DELETE"), "c0")).status).toBe(204);
    expect((await s.routes.put(put({ chat: chat() }), "one-more")).status).toBe(204);
  });

  test("401 when the account was deleted while saving", async () => {
    s.store.put = async () => "no-user";
    expect((await s.routes.put(put({ chat: chat() }), "c1")).status).toBe(401);
  });

  test("403 for another site's Origin, a missing Origin, or an Origin that only starts the same", async () => {
    for (const origin of ["https://evil.example", "http://localhost:3000.evil.example", "null", ORIGIN + "/", "http://localhost:3001"]) {
      expect((await s.routes.put(put({ chat: chat() }), "c1")).status).toBe(204); // control
      s.store.rows.clear();
      expect((await s.routes.put(put({ chat: chat() }, { Origin: origin }), "c1")).status, origin).toBe(403);
      expect((await s.routes.remove(req("DELETE", null, { Origin: origin }), "c1")).status, origin).toBe(403);
    }
    expect((await s.routes.put(put({ chat: chat() }, {}), "c1")).status).toBe(403);
    expect((await s.routes.remove(req("DELETE", null, {}), "c1")).status).toBe(403);
    expect(s.store.rows.size).toBe(0);
  });

  test("the Origin is checked before the login, so a foreign page learns nothing", async () => {
    s.as.current = null;
    expect((await s.routes.put(put({ chat: chat() }, { Origin: "https://evil.example" }), "c1")).status).toBe(403);
  });
});

describe("GET", () => {
  test("gives the user's chats, newest first, readable again", async () => {
    await s.routes.put(put({ chat: chat("a", "first chat") }), "a");
    await s.routes.put(put({ chat: chat("b", "second chat") }), "b");
    const answer = await s.routes.list(req("GET", null, {}));
    expect(answer.status).toBe(200);
    const body = await answer.json();
    expect(body.chats.map((c: SavedChat) => c.id)).toEqual(["b", "a"]);
    expect(body.chats[0].text).toBe("second chat");
  });

  test("needs no Origin (it only reads)", async () => {
    expect((await s.routes.list(req("GET", null, {}))).status).toBe(200);
  });

  test("each user sees only their own chats", async () => {
    await s.routes.put(put({ chat: chat("a", "user one's chat") }), "a");
    s.as.current = "u2";
    await s.routes.put(put({ chat: chat("z", "user two's chat") }), "z");
    const two = await (await s.routes.list(req("GET", null, {}))).json();
    expect(two.chats.map((c: SavedChat) => c.id)).toEqual(["z"]);
    s.as.current = "u1";
    const one = await (await s.routes.list(req("GET", null, {}))).json();
    expect(one.chats.map((c: SavedChat) => c.id)).toEqual(["a"]);
  });

  test("a user's chat id asked for by another user changes nothing for the first", async () => {
    await s.routes.put(put({ chat: chat("shared-id", "mine") }), "shared-id");
    s.as.current = "u2";
    expect((await s.routes.put(put({ chat: chat("shared-id", "theirs") }), "shared-id")).status).toBe(204);
    expect((await s.routes.remove(req("DELETE"), "shared-id")).status).toBe(204);
    s.as.current = "u1";
    const body = await (await s.routes.list(req("GET", null, {}))).json();
    expect(body.chats).toHaveLength(1);
    expect(body.chats[0].text).toBe("mine");
  });

  test("a row that cannot be opened, or is not a chat, is skipped, not an error", async () => {
    await s.routes.put(put({ chat: chat("good", "good chat") }), "good");
    s.store.rows.get("u1")!.push(
      { id: "garbage", data: "not even close" },
      { id: "other-user", data: seal("u2", "other-user", JSON.stringify(chat("other-user"))) },
      { id: "not-json", data: seal("u1", "not-json", "this is not json") },
      { id: "wrong-shape", data: seal("u1", "wrong-shape", JSON.stringify({ id: "wrong-shape", text: 5 })) },
    );
    const answer = await s.routes.list(req("GET", null, {}));
    expect(answer.status).toBe(200);
    expect((await answer.json()).chats.map((c: SavedChat) => c.id)).toEqual(["good"]);
  });
});

describe("DELETE", () => {
  test("deletes, and is 204 also when the chat is already gone", async () => {
    await s.routes.put(put({ chat: chat("c1") }), "c1");
    expect((await s.routes.remove(req("DELETE"), "c1")).status).toBe(204);
    expect(s.store.rows.get("u1")).toEqual([]);
    expect((await s.routes.remove(req("DELETE"), "c1")).status).toBe(204);
    expect((await s.routes.remove(req("DELETE"), "never-existed")).status).toBe(204);
  });
});
