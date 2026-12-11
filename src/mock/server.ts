/**
 * DEMO DATA. Stands in for the engine so the screen can be built first.
 * Deleted when the two halves are joined (docs/JOIN.md).
 */
import { MAX_CHARS, type HandleReview, type ReviewError, type ReviewResult } from "@/contract";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "@/contract/expected";

const NOTICE = "DEMO DATA: the real engine is not connected yet, so this shows an example.";

function fail(code: ReviewError["error"]["code"], message: string): Response {
  const body: ReviewError = { error: { code, message } };
  return Response.json(body, { status: code === "rate_limited" ? 429 : 400 });
}

export const handleReview: HandleReview = async (request) => {
  let text: unknown;
  try {
    text = ((await request.json()) as { text?: unknown } | null)?.text;
  } catch {
    return fail("bad_request", "Something went wrong. Please try again.");
  }
  if (typeof text !== "string") return fail("bad_request", "Something went wrong. Please try again.");
  if (text.trim() === "") return fail("empty", "Paste a client's message first.");
  if (text.length > MAX_CHARS) return fail("too_long", "Trim this to the request itself.");

  await new Promise((done) => setTimeout(done, 1500));

  // Type one of these words to see each state on the screen.
  if (text.includes("DEMO-LIMIT")) return fail("rate_limited", "That's a lot of reviews. Please wait a minute.");
  if (text.includes("DEMO-CRASH")) return new Response("crash", { status: 500 });

  const base = text === EXPECTED_VAGUE.original ? EXPECTED_VAGUE : EXPECTED_BAKERY;
  const result: ReviewResult = { ...base, notice: NOTICE };
  return Response.json(result);
};
