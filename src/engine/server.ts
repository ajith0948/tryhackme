/** POST /api/review. Never log the request: it holds the client's text. */
import { MAX_CHARS, type HandleReview, type ReviewError } from "@/contract";
import { proposePoints } from "./ai";
import { withSampleCache } from "./ai/sample-cache";
import { allowReview } from "./rate-limit";
import { review, type ProposePoints } from "./review";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(status: 400 | 429, code: ReviewError["error"]["code"], message: string): Response {
  const body: ReviewError = { error: { code, message } };
  return Response.json(body, { status, headers: NO_STORE });
}

const badRequest = () => fail(400, "bad_request", "Something went wrong. Please try again.");

export function createHandler(propose: ProposePoints): HandleReview {
  return async (request) => {
    let body: { text?: unknown; client?: unknown; chatEnd?: unknown } | null;
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return badRequest();
    }
    const text = body?.text;
    if (typeof text !== "string") return badRequest();
    // Round 3, pasted chats. Both optional; a wrong type is a bad request, never a silent plain review.
    const client = body?.client;
    const chatEnd = body?.chatEnd;
    if (client !== undefined && (typeof client !== "string" || client.trim() === "" || client.length > 60)) return badRequest();
    if (chatEnd !== undefined && (typeof chatEnd !== "number" || !Number.isInteger(chatEnd) || chatEnd < 0)) return badRequest();
    if (text.trim() === "") return fail(400, "empty", "Paste a client's message first.");
    if (text.length > MAX_CHARS) return fail(400, "too_long", "Trim this to the request itself.");

    // Checked last, so a mistake does not use up the limit.
    const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    if (!(await allowReview(visitor))) {
      return fail(429, "rate_limited", "That's a lot of reviews. Please wait a while and try again.");
    }

    const chat = typeof client === "string" ? { client, chatEnd: chatEnd as number | undefined } : undefined;
    return Response.json(await review(text, propose, chat), { headers: NO_STORE });
  };
}

export const handleReview: HandleReview = createHandler(withSampleCache(proposePoints));
