import { beforeEach, describe, expect, test, vi } from "vitest";

let ready = true;
let redisIsOn = true;
let dbFails = false;
let redisFails = false;
let ai = "ok";
const query = vi.fn();

vi.mock("../../../src/accounts/config", () => ({ accountsReady: () => ready, redisOn: () => redisIsOn }));
vi.mock("../../../src/accounts/auth", () => ({ getPool: () => ({ query }) }));
vi.mock("../../../src/engine/ai", () => ({ aiStatus: async () => ai }));
vi.mock("../../../src/accounts/redis", () => ({
  withRedis: async (work: (r: unknown) => Promise<unknown>) => (redisFails ? undefined : work({ ping: async () => "PONG" })),
}));

import { getHealth, resetHealth } from "../../../src/accounts/health";
import { GET } from "../../../src/app/api/health/route";

beforeEach(() => {
  ready = true;
  redisIsOn = true;
  dbFails = false;
  redisFails = false;
  ai = "ok";
  resetHealth();
  query.mockReset();
  query.mockImplementation(async () => (dbFails ? Promise.reject(new Error("secret-host.example refused")) : { rows: [] }));
});

describe("health", () => {
  test("everything ok answers 200, never cached", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, database: "ok", redis: "ok", ai: "ok" });
  });

  test("database down is 503 and leaks nothing", async () => {
    dbFails = true;
    const response = await GET();
    expect(response.status).toBe(503);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ ok: false, database: "down", redis: "ok", ai: "ok" });
    expect(text).not.toContain("secret-host");
  });

  test("Redis down is still 200", async () => {
    redisFails = true;
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, database: "ok", redis: "down", ai: "ok" });
  });

  test("the AI down is still 200: the quick check takes over", async () => {
    ai = "down";
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, database: "ok", redis: "ok", ai: "down" });
  });

  test("off when not set up", async () => {
    ready = false;
    redisIsOn = false;
    ai = "off";
    expect(await getHealth()).toEqual({ ok: true, database: "off", redis: "off", ai: "off" });
    expect(query).not.toHaveBeenCalled();
  });

  test("calls at the same moment, and within 30 seconds, share one check", async () => {
    await Promise.all([getHealth(1_000), getHealth(1_000), getHealth(2_000)]);
    await getHealth(20_000);
    expect(query).toHaveBeenCalledTimes(1);
    await getHealth(32_000);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
