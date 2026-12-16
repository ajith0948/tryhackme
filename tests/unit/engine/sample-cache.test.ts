import { beforeEach, describe, expect, test, vi } from "vitest";

const store = new Map<string, string>();
let redisOn = true;
const gets: string[] = [];
const sets: { key: string; value: string; options: unknown }[] = [];

vi.mock("../../../src/accounts/redis", () => ({
  withRedis: async (work: (r: unknown) => Promise<unknown>) =>
    redisOn
      ? work({
          get: async (key: string) => (gets.push(key), store.get(key) ?? null),
          set: async (key: string, value: string, options: unknown) => (sets.push({ key, value, options }), store.set(key, value)),
        })
      : undefined,
}));

import { SAMPLES } from "../../../src/contract/samples";
import { withSampleCache } from "../../../src/engine/ai/sample-cache";
import type { ProposePoints } from "../../../src/engine/review";
import { maskContacts, splitSentences } from "../../../src/engine/text";

const GOOD = { points: [{ sentence: 0, quote: "a", title: "t", category: "deliverables", decision: "deliverable", label: "confirmed", exclusion: false }] };

async function ask(propose: ProposePoints, text: string) {
  const masked = maskContacts(text);
  return withSampleCache(propose)(masked, splitSentences(masked));
}

beforeEach(() => {
  store.clear();
  gets.length = 0;
  sets.length = 0;
  redisOn = true;
  vi.unstubAllEnvs();
});

describe("sample cache", () => {
  test("a miss asks the AI and stores the raw reply for a day; a hit skips the AI", async () => {
    const propose = vi.fn(async () => GOOD);
    expect(await ask(propose, SAMPLES[1].text)).toEqual(GOOD);
    expect(propose).toHaveBeenCalledTimes(1);
    expect(sets).toHaveLength(1);
    expect(sets[0].key).toMatch(/^ai-sample:[0-9a-f]{64}$/);
    expect(sets[0].options).toEqual({ ex: 86_400 });
    expect(await ask(propose, SAMPLES[1].text)).toEqual(GOOD);
    expect(propose).toHaveBeenCalledTimes(1);
  });

  test("another text never touches Redis", async () => {
    const propose = vi.fn(async () => GOOD);
    await ask(propose, "Please build me a shop for my client");
    expect(propose).toHaveBeenCalledTimes(1);
    expect(gets).toHaveLength(0);
    expect(sets).toHaveLength(0);
  });

  test("a broken stored value falls back to the AI", async () => {
    const propose = vi.fn(async () => GOOD);
    await ask(propose, SAMPLES[0].text);
    for (const key of store.keys()) store.set(key, "{not json");
    expect(await ask(propose, SAMPLES[0].text)).toEqual(GOOD);
    expect(propose).toHaveBeenCalledTimes(2);
  });

  test("a reply with no points is not stored", async () => {
    await ask(vi.fn(async () => ({ points: [] })), SAMPLES[0].text);
    expect(sets).toHaveLength(0);
  });

  test("an AI error passes through and stores nothing", async () => {
    await expect(ask(vi.fn(async () => Promise.reject(new Error("down"))), SAMPLES[2].text)).rejects.toThrow("down");
    expect(sets).toHaveLength(0);
  });

  test("with Redis off the AI is simply asked", async () => {
    redisOn = false;
    const propose = vi.fn(async () => GOOD);
    expect(await ask(propose, SAMPLES[2].text)).toEqual(GOOD);
  });

  test("ollama skips the cache", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    const propose = vi.fn(async () => GOOD);
    await ask(propose, SAMPLES[1].text);
    expect(gets).toHaveLength(0);
    expect(sets).toHaveLength(0);
  });
});
