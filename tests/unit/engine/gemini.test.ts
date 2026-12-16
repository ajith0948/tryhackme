import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const generateContent = vi.fn();
const get = vi.fn();
vi.mock("@google/genai", () => {
  class ApiError extends Error {
    constructor(readonly status: number) {
      super(`failed with ${status}: Sweet Crumbs`);
    }
  }
  class GoogleGenAI {
    models = { generateContent, get };
  }
  return { ApiError, GoogleGenAI, ThinkingLevel: { MINIMAL: "MINIMAL" } };
});

import { ApiError } from "@google/genai";
import { checkGemini, MODELS, proposeWithGemini } from "../../../src/engine/ai/gemini";
import { splitSentences } from "../../../src/engine/text";

const failWith = (status: number) => new (ApiError as unknown as new (status: number) => Error)(status);
const sentences = splitSentences("Need a website for my bakery Sweet Crumbs.");
const answer = { text: '{"points":[]}' };
const log = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  generateContent.mockReset();
  get.mockReset();
  log.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Runs the call and skips the waiting between tries. */
async function run() {
  const result = proposeWithGemini(sentences).then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.runAllTimersAsync();
  return result;
}

describe("the Gemini call", () => {
  test("a good first answer needs one call", async () => {
    generateContent.mockResolvedValue(answer);
    expect(await run()).toEqual({ value: { points: [] } });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  test("both models busy: it waits and tries both again", async () => {
    generateContent.mockRejectedValueOnce(failWith(503)).mockRejectedValueOnce(failWith(503)).mockResolvedValue(answer);
    expect(await run()).toEqual({ value: { points: [] } });
    expect(generateContent.mock.calls.map(([call]) => call.model)).toEqual([MODELS[0], MODELS[1], MODELS[0]]);
    expect(log).not.toHaveBeenCalled();
  });

  test("busy for too long: it gives up after four rounds", async () => {
    generateContent.mockRejectedValue(failWith(503));
    expect(await run()).toHaveProperty("error");
    expect(generateContent).toHaveBeenCalledTimes(8);
  });

  test.each([400, 403, 429])("a failure that will not pass (%i) is not tried again", async (status) => {
    generateContent.mockRejectedValue(failWith(status));
    expect(await run()).toHaveProperty("error");
    expect(generateContent).toHaveBeenCalledTimes(MODELS.length);
  });

  test("the log holds only the kind of failure, never the client's words", async () => {
    generateContent.mockRejectedValue(failWith(429));
    await run();
    expect(log.mock.calls).toEqual([["AI unavailable:", 429]]);
  });
});

describe("the key check", () => {
  test("ok, down and off", async () => {
    get.mockResolvedValue({ name: "x" });
    expect(await checkGemini()).toBe("ok");
    get.mockRejectedValue(failWith(400));
    expect(await checkGemini()).toBe("down");
    vi.stubEnv("GEMINI_API_KEY", " ");
    expect(await checkGemini()).toBe("off");
    expect(generateContent).not.toHaveBeenCalled();
  });
});
