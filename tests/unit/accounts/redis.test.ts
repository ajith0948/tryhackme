import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@upstash/redis", () => ({ Redis: class {} }));

import { resetRedis, withRedis } from "../../../src/accounts/redis";

function env(on: boolean) {
  vi.unstubAllEnvs();
  for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) {
    vi.stubEnv(name, on ? "x" : "");
  }
}

beforeEach(() => resetRedis());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("withRedis", () => {
  test("is undefined and does not run the work when Redis is off", async () => {
    env(false);
    const work = vi.fn();
    expect(await withRedis(work)).toBeUndefined();
    expect(work).not.toHaveBeenCalled();
  });

  test("returns the answer, and null stays null", async () => {
    env(true);
    expect(await withRedis(async () => 5)).toBe(5);
    expect(await withRedis(async () => null)).toBeNull();
  });

  test("a failure gives undefined, then Redis rests for 30 seconds", async () => {
    env(true);
    vi.useFakeTimers();
    expect(await withRedis(async () => Promise.reject(new Error("boom")))).toBeUndefined();
    const work = vi.fn(async () => 1);
    expect(await withRedis(work)).toBeUndefined();
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_001);
    expect(await withRedis(work)).toBe(1);
  });

  test("a call that does not answer in a second is a failure", async () => {
    env(true);
    vi.useFakeTimers();
    const pending = withRedis(() => new Promise<number>(() => {}));
    await vi.advanceTimersByTimeAsync(1_001);
    expect(await pending).toBeUndefined();
  });
});
