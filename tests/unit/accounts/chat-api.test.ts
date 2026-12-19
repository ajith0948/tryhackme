/**
 * The routes, the real store and the real encryption together, against Postgres. Skipped unless TEST_DATABASE_URL is
 * set. Everything happens in a schema of its own, dropped at the end.
 */
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createChatRoutes, type ChatRoutes } from "@/accounts/chat-routes";
import { createChatStore } from "@/accounts/chat-store";
import { EXPECTED_BAKERY } from "@/contract/expected";
import { FIRST_CHAT_ID, chatsReducer, initialChats } from "@/lib/chats";
import { toSaved, type SavedChat } from "@/lib/saved-chat";

const url = process.env.TEST_DATABASE_URL;
const schema = `chat_api_${randomBytes(4).toString("hex")}`;
const ORIGIN = "http://localhost:3000";
const SECRET = "Need a website for my bakery in Pune, budget 5000 rupees.";

function chat(id: string, text = SECRET): SavedChat {
  let state = chatsReducer(initialChats(), { type: "setText", id: FIRST_CHAT_ID, text });
  state = chatsReducer(state, { type: "send", id: FIRST_CHAT_ID, token: "t", kind: "first" });
  state = chatsReducer(state, { type: "answer", id: FIRST_CHAT_ID, token: "t", outcome: { ok: true, result: { ...EXPECTED_BAKERY, original: text, points: [] } } });
  return { ...toSaved(state.chats[0]), id };
}

describe.skipIf(!url)("the chats API on a real database", () => {
  const savedKey = process.env.CHATS_KEY;
  let pool: Pool;
  let routes: ChatRoutes;
  let who: string | null = "u1";

  beforeAll(async () => {
    process.env.CHATS_KEY = randomBytes(32).toString("base64");
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new Pool({ connectionString: url, max: 5, options: `-c search_path=${schema}` });
    await pool.query(`CREATE TABLE "user" (id text PRIMARY KEY, email text)`);
    await pool.query(`CREATE TABLE chat (
      user_id    text        NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      id         text        NOT NULL,
      data       text        NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, id)
    )`);
    routes = createChatRoutes({
      user: async () => (who ? { id: who } : null),
      store: createChatStore(() => pool),
      ready: () => true,
      allow: () => true,
      ownOrigin: () => [ORIGIN],
    });
  });

  afterAll(async () => {
    if (savedKey === undefined) delete process.env.CHATS_KEY;
    else process.env.CHATS_KEY = savedKey;
    if (!pool) return;
    await pool.end();
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  });

  beforeEach(async () => {
    await pool.query(`DELETE FROM "user"`);
    await pool.query(`INSERT INTO "user" (id) VALUES ('u1'), ('u2')`);
    who = "u1";
  });

  const send = (method: string, body?: unknown, headers: Record<string, string> = { Origin: ORIGIN }) =>
    new Request(`${ORIGIN}/api/chats/x`, { method, body: body === undefined ? null : JSON.stringify(body), headers });
  const ids = async () => ((await (await routes.list(send("GET", undefined, {}))).json()) as { chats: SavedChat[] }).chats.map((c) => c.id);

  test("each user sees only their own chats", async () => {
    expect((await routes.put(send("PUT", { chat: chat("a") }), "a")).status).toBe(204);
    who = "u2";
    expect((await routes.put(send("PUT", { chat: chat("b") }), "b")).status).toBe(204);
    expect(await ids()).toEqual(["b"]);
    who = "u1";
    expect(await ids()).toEqual(["a"]);
  });

  test("a chat id of user 1 used by user 2 changes nothing for user 1", async () => {
    await routes.put(send("PUT", { chat: chat("a", "user one's words") }), "a");
    who = "u2";
    expect((await routes.put(send("PUT", { chat: chat("a", "user two's words") }), "a")).status).toBe(204);
    expect((await routes.remove(send("DELETE"), "a")).status).toBe(204);
    who = "u1";
    const [mine] = ((await (await routes.list(send("GET", undefined, {}))).json()) as { chats: SavedChat[] }).chats;
    expect(mine.id).toBe("a");
    expect(mine.text).toBe("user one's words");
  });

  test("the stored data column holds no readable text", async () => {
    await routes.put(send("PUT", { chat: chat("a") }), "a");
    const { rows } = await pool.query<{ data: string }>("SELECT data FROM chat");
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    // Long words only: the data is random, and a 4-letter word turns up in it by chance now and then.
    for (const word of ["bakery", "rupees", "website"]) expect(rows[0].data).not.toContain(word);
  });

  test("a row copied to another user cannot be read", async () => {
    await routes.put(send("PUT", { chat: chat("a") }), "a");
    await pool.query(`INSERT INTO chat (user_id, id, data) SELECT 'u2', id, data FROM chat WHERE user_id = 'u1'`);
    who = "u2";
    expect(await ids()).toEqual([]);
  });

  test("a foreign Origin, or none, gets 403 and changes nothing", async () => {
    expect((await routes.put(send("PUT", { chat: chat("a") }, { Origin: "https://evil.example" }), "a")).status).toBe(403);
    expect((await routes.put(send("PUT", { chat: chat("a") }, {}), "a")).status).toBe(403);
    await routes.put(send("PUT", { chat: chat("a") }), "a");
    expect((await routes.remove(send("DELETE", undefined, { Origin: "https://evil.example" }), "a")).status).toBe(403);
    expect(await ids()).toEqual(["a"]);
  });

  test("deleting the user deletes the chats", async () => {
    await routes.put(send("PUT", { chat: chat("a") }), "a");
    await pool.query(`DELETE FROM "user" WHERE id = 'u1'`);
    expect(Number((await pool.query("SELECT count(*) FROM chat")).rows[0].count)).toBe(0);
  });

  test("not logged in is 401", async () => {
    who = null;
    expect((await routes.list(send("GET", undefined, {}))).status).toBe(401);
  });

  test("a user that was deleted meanwhile is 401, not an error", async () => {
    who = "ghost";
    expect((await routes.put(send("PUT", { chat: chat("a") }), "a")).status).toBe(401);
  });
});
