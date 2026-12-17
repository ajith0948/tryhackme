import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { allowReview } from "../../../src/engine/rate-limit";
import type { ProposePoints } from "../../../src/engine/review";
import { createHandler } from "../../../src/engine/server";

// These tests use the memory limiter, whatever keys the laptop has.
beforeAll(() => {
  for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) vi.stubEnv(name, "");
});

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
  ["client is a number", '{"text":"Need a logo","client":5}', 400, "bad_request", "Something went wrong. Please try again."],
  ["client is empty", '{"text":"Need a logo","client":" "}', 400, "bad_request", "Something went wrong. Please try again."],
  ["chatEnd is negative", '{"text":"Need a logo","client":"Asha","chatEnd":-1}', 400, "bad_request", "Something went wrong. Please try again."],
  ["chatEnd is not whole", '{"text":"Need a logo","client":"Asha","chatEnd":1.5}', 400, "bad_request", "Something went wrong. Please try again."],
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

  test("it opens again after an hour", async () => {
    const start = 1_000_000;
    for (let i = 0; i < 30; i++) expect(await allowReview("later", start)).toBe(true);
    expect(await allowReview("later", start + 3_599_999)).toBe(false);
    expect(await allowReview("later", start + 3_600_000)).toBe(true);
  });
});

describe("what the engine may import", () => {
  /** Every .ts file under src/engine. */
  function files(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(join(dir, entry.name)) : entry.name.endsWith(".ts") ? [join(dir, entry.name)] : [],
    );
  }

  test("nothing in src/engine imports better-auth or pg, and the only account files it uses are the limiter and Redis", () => {
    for (const file of files(join(__dirname, "../../../src/engine"))) {
      const imports = [...readFileSync(file, "utf8").matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1]);
      for (const name of imports) {
        expect(name, file).not.toMatch(/^(better-auth|pg|@better-auth|@upstash|nodemailer)/);
        if (/accounts/.test(name)) expect(name, file).toMatch(/accounts\/(limiter|redis)$/);
      }
    }
  });
});

test("a pasted chat with its client comes back marked as a chat", async () => {
  const text = "1/1/26, 9:00 am - Asha: need a poster\n1/1/26, 9:01 am - Dev: A3 size?\n1/1/26, 9:02 am - Asha: ok";
  const response = await post(JSON.stringify({ text, client: "Asha", chatEnd: text.length }));
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.chat).toEqual({ client: "Asha", speakers: ["Asha", "Dev"] });
  expect(body.original).toBe(text);
});
