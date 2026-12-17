/**
 * Puts a review together. The AI only proposes points; our code checks them and writes everything else.
 * If the AI fails in any way, the quick check runs instead, so the user always gets a result.
 * Never log anything here: the message is the client's text.
 */
import type { Point, ReviewResult } from "@/contract";
import { AiReplySchema, type AiPoint } from "./ai-point";
import { speakerViews, type SpeakerViews } from "./chat";
import { checkPoints, NOT_IN_MESSAGE } from "./check";
import { buildResult } from "./outputs";
import { quickPoints } from "./quick-review";
import { findQuotes } from "./quote";
import { maskContacts, splitSentences, type Sentence } from "./text";

export type ProposePoints = (maskedText: string, sentences: Sentence[]) => Promise<unknown>;

/** Round 3: a pasted chat, and which of its names is the client. */
export interface ChatInput {
  client: string;
  /** Where the pasted chat ends. Text after it is the client's. */
  chatEnd?: number;
}

const TIME_LIMIT_MS = 40_000;
/** The freelancer's sentences are numbered from here, so a point's sentence number says whose words it is. */
export const FREELANCER_FROM = 1000;
const QUICK_NOTICE =
  "Quick check: the AI is unavailable right now, so only our rules ran. Nothing is marked Confirmed.";
const NO_PROJECT_NOTICE =
  "We could not find a project request in this message. Paste the part about the work.";
const YOUR_WORDS = "These are your words, not the client's. Only the client's words can confirm something.";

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

/** A quote cut from a view must still be the exact original words (it must not reach across someone else's). */
const sameAsOriginal = (text: string) => (p: Point) =>
  p.quote === null || text.slice(p.quote.start, p.quote.end) === p.quote.text;

async function plainReview(text: string, propose: ProposePoints): Promise<ReviewResult> {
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

/**
 * A pasted chat. The AI sees every sentence, the freelancer's marked, and proposes points from both sides. Our code
 * then checks the client's points against the client's words only, and the freelancer's against the freelancer's
 * only. The freelancer's become "You proposed" and never facts.
 */
async function chatReview(text: string, views: SpeakerViews, propose: ProposePoints): Promise<ReviewResult> {
  const clientMasked = maskContacts(views.client_);
  const othersMasked = maskContacts(views.others);
  const clientSentences = splitSentences(clientMasked);
  const othersSentences = splitSentences(othersMasked).map(
    (s): Sentence => ({ ...s, n: s.n + FREELANCER_FROM, by: "freelancer" }),
  );
  const sentences = [...clientSentences, ...othersSentences].sort((a, b) => a.start - b.start);

  const reply = await within(propose(maskContacts(text), sentences), TIME_LIMIT_MS);
  const proposed = AiReplySchema.parse(reply).points;
  const fromClient: AiPoint[] = proposed.filter((p) => p.sentence < FREELANCER_FROM);
  const fromOthers: AiPoint[] = proposed
    .filter((p) => p.sentence >= FREELANCER_FROM)
    .map((p) => ({ ...p, sentence: p.sentence - FREELANCER_FROM }));

  const checked = checkPoints(views.client_, fromClient);
  const points = checked.points.filter(sameAsOriginal(text));
  // A "client" point quoting the freelancer is refused with a clearer reason.
  const plainOthers = splitSentences(othersMasked);
  const rejected = checked.receipt.rejected.map((r) =>
    r.reason === NOT_IN_MESSAGE && r.quote !== null && findQuotes(othersMasked, plainOthers, -1, r.quote).length > 0
      ? { ...r, reason: YOUR_WORDS }
      : r,
  );
  const dropped = checked.points.length - points.length;
  const receipt = {
    ...checked.receipt,
    verified: checked.receipt.verified - dropped,
    rejected: [
      ...rejected,
      ...checked.points
        .filter((p) => !sameAsOriginal(text)(p))
        .map((p) => ({ title: p.title, quote: p.quote?.text ?? null, reason: NOT_IN_MESSAGE })),
    ],
  };

  const suggested = checkPoints(views.others, fromOthers, { ownVague: false })
    .points.filter(sameAsOriginal(text))
    .flatMap((p) => (p.quote ? [{ decision: p.decision, title: p.title, quote: p.quote }] : []));

  const nothingFound = proposed.length === 0 && points.length === 0;
  return buildResult({
    original: text,
    read: views.client_,
    mode: "full",
    notice: nothingFound ? NO_PROJECT_NOTICE : null,
    receipt,
    points,
    chat: { client: views.client, speakers: views.speakers },
    proposals: suggested,
  });
}

export async function review(text: string, propose: ProposePoints, chat?: ChatInput): Promise<ReviewResult> {
  const views = chat ? speakerViews(text, chat.client, chat.chatEnd) : null;
  try {
    return views ? await chatReview(text, views, propose) : await plainReview(text, propose);
  } catch {
    return buildResult({
      original: text,
      read: views?.client_,
      mode: "quick",
      notice: QUICK_NOTICE,
      receipt: null,
      points: views ? quickPoints(views.client_).filter(sameAsOriginal(text)) : quickPoints(text),
      ...(views ? { chat: { client: views.client, speakers: views.speakers }, proposals: [] } : {}),
    });
  }
}
