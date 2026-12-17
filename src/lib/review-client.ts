import type { ReviewResult } from "@/contract";

const FAILED = "Something went wrong. Your text is still here.";
const GIVE_UP_AFTER_MS = 45_000;

export type ReviewOutcome = { ok: true; result: ReviewResult } | { ok: false; message: string };

/** Asks POST /api/review. Never throws: every failure becomes a message to show. */
export async function requestReview(
  text: string,
  fetcher: typeof fetch = fetch,
  /** Round 3: a pasted chat's client and where the chat ends. */
  chat?: { client: string; chatEnd: number },
): Promise<ReviewOutcome> {
  try {
    const response = await fetcher("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chat ? { text, client: chat.client, chatEnd: chat.chatEnd } : { text }),
      signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
    });
    const body: unknown = await response.json();
    if (response.ok && isResult(body)) return { ok: true, result: body };
    return { ok: false, message: serverMessage(body) ?? FAILED };
  } catch {
    return { ok: false, message: FAILED };
  }
}

function isResult(body: unknown): body is ReviewResult {
  const result = body as Partial<ReviewResult> | null;
  return typeof result?.original === "string" && Array.isArray(result.points) && Array.isArray(result.brief);
}

function serverMessage(body: unknown): string | null {
  const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof message === "string" && message !== "" ? message : null;
}
