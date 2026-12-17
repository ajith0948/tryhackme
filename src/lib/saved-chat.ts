/**
 * A chat as it is saved for a logged-in user, and back. See docs/ACCOUNTS.md.
 *
 * The same shape guards both ends: the server checks it on PUT (so nothing odd is stored), and the screen checks it on
 * load (so a broken or old row is dropped instead of crashing the page). Sizes are capped for the same reason.
 */
import { z } from "zod";
import { BRIEF_FIELD_IDS, DECISION_IDS, MAX_CHARS, MAX_QUESTIONS, type ReviewResult } from "@/contract";
import { conversationText, emptyChat, type Chat, type ResultTab } from "@/lib/chats";
import type { Draft } from "@/lib/draft";

/** Ids of chats on the server. The id in the address and the id in the body are both held to this. */
export const CHAT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A paste box can hold more than MAX_CHARS (it only warns), so leave room. Longer is cut when saving. */
export const MAX_TEXT = MAX_CHARS * 4;
const MAX_TURNS = 100;
const MAX_LINES = 200;
const MAX_POINTS = 300;
const MAX_ID = 200;

const short = z.string().max(2_000);
const idText = z.string().min(1).max(MAX_ID);
const count = z.number().int().min(0).max(100_000);
const longText = z.string().max(MAX_TEXT);

const quote = z
  .object({ text: longText, start: count, end: count })
  .refine((q) => q.start <= q.end, "quote ends before it starts");

const point = z.object({
  id: idText,
  label: z.enum(["confirmed", "unclear", "missing"]),
  category: z.enum(["deliverables", "features", "constraints", "dates", "responsibilities", "look"]),
  decision: z.enum(DECISION_IDS),
  title: short,
  reason: short,
  quote: quote.nullable(),
  exclusion: z.boolean(),
});

const rejection = z.object({ title: short, quote: short.nullable(), reason: short });

const lineSource = z.enum(["client", "tbc", "none"]);

const briefField = z.object({
  id: z.enum(BRIEF_FIELD_IDS),
  heading: short,
  lines: z.array(z.object({ id: idText, text: short, source: lineSource, quote: longText.nullable() })).max(MAX_LINES),
});

const question = z.object({
  id: idText,
  text: short,
  decisions: z.array(z.enum(DECISION_IDS)).max(DECISION_IDS.length),
});

const reviewResult = z
  .object({
    mode: z.enum(["full", "quick"]),
    notice: short.nullable(),
    original: longText,
    projectType: z.enum(["website", "general"]),
    summary: z.object({ confirmed: count, unclear: count, missing: count }),
    receipt: z
      .object({
        proposed: count,
        verified: count,
        rejected: z.array(rejection).max(MAX_POINTS),
        downgraded: z.array(rejection).max(MAX_POINTS),
      })
      .nullable(),
    points: z.array(point).max(MAX_POINTS),
    brief: z.array(briefField).max(BRIEF_FIELD_IDS.length),
    checklist: z.array(z.object({ id: idText, text: short, quote: longText })).max(MAX_LINES),
    questions: z.array(question).max(MAX_QUESTIONS),
    moreQuestions: z.array(question).max(MAX_LINES),
    // Round 3: a pasted chat.
    chat: z.object({ client: short, speakers: z.array(short).max(MAX_LINES) }).optional(),
    proposals: z
      .array(z.object({ id: idText, decision: z.enum(DECISION_IDS), title: short, quote, settled: z.boolean() }))
      .max(MAX_POINTS)
      .optional(),
  })
  // A quote that does not point at the client's real words would highlight the wrong place on screen.
  .refine(
    (r) => r.points.every((p) => p.quote === null || (p.quote.end <= r.original.length && r.original.slice(p.quote.start, p.quote.end) === p.quote.text)),
    "a quote does not match the original",
  );

const draftLine = z.object({
  id: idText,
  text: short,
  source: z.enum(["client", "tbc", "none", "user"]),
  quote: longText.nullable(),
});

const draftQuestion = z.object({ id: idText, text: short });

const draft = z.object({
  brief: z
    .array(z.object({ id: z.enum(BRIEF_FIELD_IDS), heading: short, lines: z.array(draftLine).max(MAX_LINES) }))
    .max(BRIEF_FIELD_IDS.length),
  checklist: z.array(draftLine).max(MAX_LINES),
  questions: z.array(draftQuestion).max(MAX_LINES),
  moreQuestions: z.array(draftQuestion).max(MAX_LINES),
  edited: z.boolean(),
});

export const savedChatSchema = z
  .object({
    id: z.string().regex(CHAT_ID),
    text: longText,
    /** Round 3: the client picked for a pasted chat. Older saved chats do not have it. */
    client: short.nullable().optional(),
    turns: z.array(longText).max(MAX_TURNS),
    result: reviewResult.nullable(),
    draft: draft.nullable(),
    tab: z.enum(["review", "brief", "questions"]),
    reply: longText,
  })
  // A result and its draft belong together, and the result's `original` is exactly the conversation. The screen
  // relies on both (it cuts quotes out of `original` by position).
  .refine((c) => (c.result === null) === (c.draft === null), "result and draft go together")
  .refine((c) => (c.result === null ? c.turns.length === 0 : c.result.original === conversationText(c.turns)), "turns do not match the result");

/** What is stored for one chat. */
export type SavedChat = z.infer<typeof savedChatSchema>;

/** The part of a chat worth keeping. Pending requests, errors and `updating` are left out on purpose. */
export function toSaved(chat: Chat): SavedChat {
  const reviewed = chat.result !== null && chat.draft !== null;
  return {
    id: chat.id,
    text: chat.text.slice(0, MAX_TEXT),
    ...(chat.client !== null ? { client: chat.client.slice(0, 2_000) } : {}),
    turns: reviewed ? chat.turns : [],
    result: reviewed ? chat.result : null,
    draft: reviewed ? chat.draft : null,
    tab: chat.tab,
    reply: chat.reply.slice(0, MAX_TEXT),
  };
}

/** A saved chat back on the screen: done if it has a result, editing if not. Null for anything that is not valid. */
export function fromSaved(data: unknown): Chat | null {
  const parsed = savedChatSchema.safeParse(data);
  if (!parsed.success) return null;
  const saved = parsed.data;
  const reviewed = saved.result !== null;
  return {
    ...emptyChat(saved.id),
    text: saved.text,
    client: saved.client ?? null,
    turns: saved.turns,
    status: reviewed ? "done" : "editing",
    result: saved.result as ReviewResult | null,
    draft: saved.draft as Draft | null,
    tab: saved.tab as ResultTab,
    reply: saved.reply,
    // Equal, so a chat that comes back shows no "new result" dot.
    round: reviewed ? 1 : 0,
    seenRound: reviewed ? 1 : 0,
  };
}
