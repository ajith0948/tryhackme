/**
 * Puts a review together. The AI only proposes points; our code checks them and writes everything else.
 * If the AI fails in any way, the quick check runs instead, so the user always gets a result.
 * Never log anything here: the message is the client's text.
 */
import type { ReviewResult } from "@/contract";
import { AiReplySchema } from "./ai-point";
import { checkPoints } from "./check";
import { buildResult } from "./outputs";
import { quickPoints } from "./quick-review";
import { maskContacts, splitSentences, type Sentence } from "./text";

export type ProposePoints = (maskedText: string, sentences: Sentence[]) => Promise<unknown>;

const TIME_LIMIT_MS = 40_000;
const QUICK_NOTICE =
  "Quick check: the AI is unavailable right now, so only our rules ran. Nothing is marked Confirmed.";
const NO_PROJECT_NOTICE =
  "We could not find a project request in this message. Paste the part about the work.";

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The AI took too long.")), ms);
  });
  try {
    return await Promise.race([work, timeUp]);
  } finally {
    clearTimeout(timer);
  }
}

async function fullReview(text: string, propose: ProposePoints): Promise<ReviewResult> {
  const masked = maskContacts(text);
  const reply = await within(propose(masked, splitSentences(masked)), TIME_LIMIT_MS);
  const proposed = AiReplySchema.parse(reply).points;
  const { points, receipt } = checkPoints(text, proposed);
  const nothingFound = proposed.length === 0 && points.length === 0;
  return buildResult({
    original: text,
    mode: "full",
    notice: nothingFound ? NO_PROJECT_NOTICE : null,
    receipt,
    points,
  });
}

export async function review(text: string, propose: ProposePoints): Promise<ReviewResult> {
  try {
    return await fullReview(text, propose);
  } catch {
    return buildResult({
      original: text,
      mode: "quick",
      notice: QUICK_NOTICE,
      receipt: null,
      points: quickPoints(text),
    });
  }
}
