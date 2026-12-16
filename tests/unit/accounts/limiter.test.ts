import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A pretend Upstash. It runs the same steps as our Lua script, so two "servers" that use it share the counts.
const store = new Map<string, { count: number; expiresAt: number }>();
const calls: { script: string; keys: string[]; args: string[] }[] = [];
let mode: "ok" | "fail" | "hang" = "ok";

vi.mock("@upstash/redis", () => ({
  Redis: class {
    async eval(script: string, keys: string[], args: string[]) {
      calls.push({ script, keys, args });
      if (mode === "fail") throw new Error("boom");
      if (mode === "hang") return new Promise(() => {});
      const now = Date.now();
      let entry = store.get(keys[0]);
      if (entry && entry.expiresAt <= now) entry = undefined;
      entry = entry ?? { count: 0, expiresAt: now + Number(args[0]) };
      entry.count += 1;
      store.set(keys[0], entry);
      return [entry.count, entry.expiresAt - now];
    }
  },
}));

import { hit, memoryKeys, memorySize, resetLimiter } from "../../../src/accounts/limiter";

const RULE = { max: 3, windowSeconds: 60 };

function env(set: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
  for (const [name, value] of Object.entries(set)) vi.stubEnv(name, value);
}
const redisKeys = { UPSTASH_REDIS_REST_URL: "https://redis.example", UPSTASH_REDIS_REST_TOKEN: "token" };

beforeEach(() => {
  store.clear();
  calls.length = 0;
  mode = "ok";
  resetLimiter();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("memory limiter (no Redis)", () => {
  beforeEach(() => env());

  test("allows up to max, then refuses with the seconds to wait", async () => {
    for (let i = 0; i < 3; i++) expect((await hit("a", RULE, 1_000)).allowed).toBe(true);
    const refused = await hit("a", RULE, 11_000);
    expect(refused).toEqual({ allowed: false, retryAfter: 50 });
  });

  test("allowed answers carry retryAfter 0", async () => {
    expect(await hit("a", RULE, 0)).toEqual({ allowed: true, retryAfter: 0 });
  });

  test("the window ends exactly at windowSeconds", async () => {
    for (let i = 0; i < 4; i++) await hit("a", RULE, 0);
    expect((await hit("a", RULE, 59_999)).allowed).toBe(false);
    expect((await hit("a", RULE, 60_000)).allowed).toBe(true);
  });

  test("each key counts alone", async () => {
    for (let i = 0; i < 4; i++) await hit("a", RULE, 0);
    expect((await hit("a", RULE, 1)).allowed).toBe(false);
    expect((await hit("b", RULE, 1)).allowed).toBe(true);
  });

  test("the same key with another rule still counts together", async () => {
    await hit("a", { max: 1, windowSeconds: 60 }, 0);
    expect((await hit("a", { max: 1, windowSeconds: 60 }, 1)).allowed).toBe(false);
  });

  test("an email or address is never kept as it is", async () => {
    await hit("login-email:alice@example.com", RULE, 0);
    await hit("203.0.113.9|/sign-in/email", RULE, 0);
    const keys = memoryKeys();
    expect(keys).toHaveLength(2);
    for (const key of keys) {
      expect(key).not.toContain("alice");
      expect(key).not.toContain("203.0.113.9");
      expect(key).toMatch(/^rl:[A-Za-z0-9_-]{43}$/);
    }
  });

  test("memory cannot grow without end", async () => {
    for (let i = 0; i < 25_000; i++) await hit(`visitor-${i}`, { max: 1, windowSeconds: 3_600 }, 0);
    expect(memorySize()).toBeLessThanOrEqual(10_000);
  });

  test("old keys are swept away", async () => {
    for (let i = 0; i < 100; i++) await hit(`old-${i}`, { max: 1, windowSeconds: 10 }, 0);
    expect(memorySize()).toBe(100);
    await hit("new", RULE, 120_000);
    expect(memorySize()).toBe(1);
  });

  test("without a secret it still works, with a key that lives as long as the process", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    for (let i = 0; i < 3; i++) await hit("a", RULE, 0);
    expect((await hit("a", RULE, 1)).allowed).toBe(false);
  });
});

describe("Redis limiter", () => {
  beforeEach(() => env(redisKeys));

  test("counts in Redis with one script (INCR, and PEXPIRE on the first hit)", async () => {
    for (let i = 0; i < 3; i++) expect((await hit("a", RULE)).allowed).toBe(true);
    const refused = await hit("a", RULE);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBeGreaterThan(0);
    expect(refused.retryAfter).toBeLessThanOrEqual(60);
    expect(calls).toHaveLength(4);
    expect(calls[0].script).toContain("INCR");
    expect(calls[0].script).toContain("PEXPIRE");
    expect(calls[0].args).toEqual(["60000"]);
    expect(memorySize()).toBe(0);
  });

  test("two servers share the count, because it lives in Redis", async () => {
    await hit("a", RULE);
    await hit("a", RULE);
    resetLimiter(); // a second server: empty memory, same Redis
    expect((await hit("a", RULE)).allowed).toBe(true);
    expect((await hit("a", RULE)).allowed).toBe(false);
  });

  test("the Redis key is an HMAC: no email, no address", async () => {
    await hit("forgot-email:alice@example.com", RULE);
    await hit("198.51.100.4|/sign-in/email", RULE);
    for (const call of calls) {
      expect(call.keys[0]).toMatch(/^rl:[A-Za-z0-9_-]{43}$/);
      expect(call.keys[0]).not.toContain("alice");
      expect(call.keys[0]).not.toContain("198.51");
    }
  });

  test("the key changes with the secret, so it cannot be guessed from the address alone", async () => {
    await hit("same", RULE);
    vi.stubEnv("BETTER_AUTH_SECRET", "b".repeat(32));
    await hit("same", RULE);
    expect(calls[0].keys[0]).not.toBe(calls[1].keys[0]);
  });

  test("a Redis error falls back to memory, and still limits", async () => {
    mode = "fail";
    for (let i = 0; i < 3; i++) expect((await hit("a", RULE, 0)).allowed).toBe(true);
    expect((await hit("a", RULE, 1)).allowed).toBe(false);
    expect(memorySize()).toBe(1);
  });

  test("after an error Redis is not asked again for a while", async () => {
    mode = "fail";
    await hit("a", RULE);
    await hit("a", RULE);
    await hit("a", RULE);
    expect(calls).toHaveLength(1);
  });

  test("a Redis that does not answer in 1 second is given up on", async () => {
    vi.useFakeTimers();
    mode = "hang";
    const pending = hit("a", RULE);
    await vi.advanceTimersByTimeAsync(999);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await pending).toEqual({ allowed: true, retryAfter: 0 });
    expect(memorySize()).toBe(1);
  });

  test("Vercel's names for the keys work too", async () => {
    env({ KV_REST_API_URL: "https://redis.example", KV_REST_API_TOKEN: "token" });
    await hit("a", RULE);
    expect(calls).toHaveLength(1);
  });
});
