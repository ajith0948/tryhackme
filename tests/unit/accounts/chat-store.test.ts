/** Needs Postgres. Skipped unless TEST_DATABASE_URL is set. Everything happens in a schema of its own, dropped at the end. */
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { MAX_CHATS, createChatStore, type ChatStore } from "@/accounts/chat-store";

const url = process.env.TEST_DATABASE_URL;
const schema = `chat_test_${randomBytes(4).toString("hex")}`;

describe.skipIf(!url)("the chat table", () => {
  let pool: Pool;
  let store: ChatStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.end();
    pool = new Pool({ connectionString: url, max: 10, options: `-c search_path=${schema}` });
    // The same SQL as docs/ACCOUNTS.md, with a minimal "user" table in front of it.
    await pool.query(`CREATE TABLE "user" (id text PRIMARY KEY, email text)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS chat (
      user_id    text        NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      id         text        NOT NULL,
      data       text        NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, id)
    )`);
    await pool.query(`CREATE INDEX IF NOT EXISTS chat_user_updated ON chat (user_id, updated_at DESC)`);
    store = createChatStore(() => pool);
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.end();
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  });

  beforeEach(async () => {
    await pool.query(`DELETE FROM "user"`);
    await pool.query(`INSERT INTO "user" (id) VALUES ('u1'), ('u2')`);
  });

  const count = async (userId: string) =>
    Number((await pool.query("SELECT count(*) FROM chat WHERE user_id = $1", [userId])).rows[0].count);

  test("put, list, replace, remove", async () => {
    expect(await store.put("u1", "a", "data-1")).toBe("ok");
    expect(await store.put("u1", "b", "data-2")).toBe("ok");
    expect(await store.list("u1")).toEqual([
      { id: "b", data: "data-2" },
      { id: "a", data: "data-1" },
    ]);
    expect(await store.put("u1", "a", "data-3")).toBe("ok");
    expect(await store.list("u1")).toEqual([
      { id: "a", data: "data-3" },
      { id: "b", data: "data-2" },
    ]);
    await store.remove("u1", "a");
    await store.remove("u1", "a"); // already gone: fine
    expect(await store.list("u1")).toEqual([{ id: "b", data: "data-2" }]);
  });

  test("each user has their own chats, even with the same chat id", async () => {
    await store.put("u1", "same", "mine");
    await store.put("u2", "same", "theirs");
    expect(await store.list("u1")).toEqual([{ id: "same", data: "mine" }]);
    expect(await store.list("u2")).toEqual([{ id: "same", data: "theirs" }]);
    await store.remove("u2", "same");
    expect(await store.list("u1")).toEqual([{ id: "same", data: "mine" }]);
  });

  test("the 101st chat is refused, but a chat that exists can still be changed", async () => {
    for (let i = 0; i < MAX_CHATS; i++) expect(await store.put("u1", `c${i}`, "x")).toBe("ok");
    expect(await store.put("u1", "extra", "x")).toBe("full");
    expect(await count("u1")).toBe(MAX_CHATS);
    expect(await store.put("u1", "c7", "changed")).toBe("ok");
    expect(await store.put("u2", "extra", "x")).toBe("ok"); // another user has their own 100
    await store.remove("u1", "c0");
    expect(await store.put("u1", "extra", "x")).toBe("ok");
  });

  test("100 holds when many requests arrive together", async () => {
    for (let i = 0; i < 90; i++) await store.put("u1", `c${i}`, "x");
    const results = await Promise.all(Array.from({ length: 40 }, (_, i) => store.put("u1", `new${i}`, "x")));
    expect(results.filter((r) => r === "ok")).toHaveLength(10);
    expect(results.filter((r) => r === "full")).toHaveLength(30);
    expect(await count("u1")).toBe(MAX_CHATS);
  });

  test("the same chat saved many times together is still one chat", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => store.put("u1", "same", `v${i}`)));
    expect(results.every((r) => r === "ok")).toBe(true);
    expect(await count("u1")).toBe(1);
  });

  test("list gives at most 100", async () => {
    for (let i = 0; i < MAX_CHATS; i++) await store.put("u1", `c${i}`, "x");
    expect(await store.list("u1")).toHaveLength(MAX_CHATS);
  });

  test("a chat for a user that does not exist is 'no-user', not an error", async () => {
    expect(await store.put("ghost", "a", "x")).toBe("no-user");
    // And the connection is still good afterwards.
    expect(await store.put("u1", "a", "x")).toBe("ok");
  });

  test("deleting the user deletes their chats", async () => {
    await store.put("u1", "a", "x");
    await store.put("u2", "a", "y");
    await pool.query(`DELETE FROM "user" WHERE id = 'u1'`);
    expect(await store.list("u1")).toEqual([]);
    expect(await store.list("u2")).toHaveLength(1);
  });

  test("a failed save gives its connection back to the pool", async () => {
    for (let i = 0; i < 30; i++) await store.put("ghost", "a", "x");
    expect(await store.put("u1", "a", "x")).toBe("ok");
  });
});
