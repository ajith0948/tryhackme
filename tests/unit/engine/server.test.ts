import { describe, expect, test } from "vitest";
import { allowReview } from "../../../src/engine/rate-limit";
import type { ProposePoints } from "../../../src/engine/review";
import { createHandler } from "../../../src/engine/server";

const broken: ProposePoints = async () => {
  throw new Error("no AI");
};
const handler = createHandler(broken);

let visitors = 0;
function post(body: string, visitor = `10.0.0.${++visitors}`) {
  return handler(
    new Request("http://localhost/api/review", {
      method: "POST",
      headers: { "x-forwarded-for": `${visitor}, 192.168.1.1` },
      body,
    }),
  );
}

test.each([
  ["not JSON", "hello", 400, "bad_request", "Something went wrong. Please try again."],
  ["no text", "{}", 400, "bad_request", "Something went wrong. Please try again."],
  ["null", "null", 400, "bad_request", "Something went wrong. Please try again."],
  ["text is a number", '{"text":5}', 400, "bad_request", "Something went wrong. Please try again."],
  ["only spaces", '{"text":"   \\n "}', 400, "empty", "Paste a client's message first."],
  ["too long", JSON.stringify({ text: "a".repeat(5001) }), 400, "too_long", "Trim this to the request itself."],
])("%s", async (_name, body, status, code, message) => {
  const response = await post(body);
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: { code, message } });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

test("a result comes back even when the AI fails", async () => {
  const response = await post(JSON.stringify({ text: "a".repeat(4999) + "." }));
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect((await response.json()).mode).toBe("quick");
});

describe("the limit of 30 reviews an hour", () => {
  test("the 31st is refused, and mistakes do not count", async () => {
    const visitor = "203.0.113.9";
    for (let i = 0; i < 40; i++) await post('{"text":""}', visitor);
    for (let i = 0; i < 30; i++) expect((await post('{"text":"need a site"}', visitor)).status).toBe(200);

    const refused = await post('{"text":"need a site"}', visitor);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("Cache-Control")).toBe("no-store");
    expect(await refused.json()).toEqual({
      error: { code: "rate_limited", message: "That's a lot of reviews. Please wait a while and try again." },
    });
    // Someone else is not affected.
    expect((await post('{"text":"need a site"}')).status).toBe(200);
  });

  test("it opens again after an hour", () => {
    const start = 1_000_000;
    for (let i = 0; i < 30; i++) expect(allowReview("later", start)).toBe(true);
    expect(allowReview("later", start + 3_599_999)).toBe(false);
    expect(allowReview("later", start + 3_600_000)).toBe(true);
  });
});
