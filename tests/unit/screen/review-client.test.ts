import { describe, expect, test } from "vitest";
import { EXPECTED_VAGUE } from "@/contract/expected";
import { requestReview } from "@/lib/review-client";

const FAILED = "Something went wrong. Your text is still here.";

describe("requestReview", () => {
  test("a good answer gives the result", async () => {
    const outcome = await requestReview("x", async () => Response.json(EXPECTED_VAGUE));
    expect(outcome).toEqual({ ok: true, result: EXPECTED_VAGUE });
  });

  test("sends the text to the review address as JSON", async () => {
    let seen: { url: unknown; init?: RequestInit } | undefined;
    await requestReview("hello there", async (url, init) => {
      seen = { url, init };
      return Response.json(EXPECTED_VAGUE);
    });
    expect(seen?.url).toBe("/api/review");
    expect(seen?.init?.method).toBe("POST");
    expect(JSON.parse(String(seen?.init?.body))).toEqual({ text: "hello there" });
    expect(seen?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  test("the server's own message is shown", async () => {
    const outcome = await requestReview("x", async () =>
      Response.json({ error: { code: "too_long", message: "Trim this to the request itself." } }, { status: 400 }),
    );
    expect(outcome).toEqual({ ok: false, message: "Trim this to the request itself." });
  });

  test.each([
    ["crashes", async () => new Response("oops", { status: 500 })],
    ["sends nonsense", async () => new Response("<html>")],
    ["sends JSON that is not a result", async () => Response.json({ hello: "world" })],
    ["sends an error with no message", async () => Response.json({ error: {} }, { status: 400 })],
    [
      "cannot be reached",
      async () => {
        throw new TypeError("network");
      },
    ],
  ])("a server that %s is handled", async (_name, fetcher) => {
    expect(await requestReview("x", fetcher)).toEqual({ ok: false, message: FAILED });
  });
});
