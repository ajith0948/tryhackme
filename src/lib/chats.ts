/**
 * Several chats at once, like a chat app: one chat per client conversation.
 *
 * Chats live in this browser tab's memory (React state). A guest's chats are kept only there: closing or refreshing
 * the tab clears them, and no server stores them (a review sends the text to /api/review, which keeps nothing). For
 * someone who is logged in, use-saved-chats.ts keeps a copy, encrypted, in their account, and the two actions `load`
 * and `reset` below bring chats in and out.
 *
 * A chat can go on after the first review: the client answers the questions, the user pastes the reply, and the
 * whole conversation is reviewed again. The engine only ever sees plain text, so the turns are joined with a blank
 * line. Every quote still points at the client's real words, because `result.original` is exactly the joined text.
 */
import { DECISION_IDS, MAX_CHARS, type DecisionId, type Point, type ReviewResult } from "@/contract";
import { createDraft, draftReducer, type Draft, type DraftAction, type DraftQuestion } from "@/lib/draft";
import type { ReviewOutcome } from "@/lib/review-client";

export type ChatStatus = "editing" | "working" | "failed" | "done";
export type ResultTab = "review" | "brief" | "questions";
/** first: the first review (or Try again after it failed). reply: review again with the client's reply. again: review the same conversation again. */
export type SendKind = "first" | "reply" | "again";

export interface Chat {
  id: string;
  /** The paste box, before the first review. */
  text: string;
  /**
   * Round 3: when the paste box holds a whole chat, the name the user picked as the client. Null until picked (the
   * first name in the chat is used). After a review, the result's `chat.client` is what counts.
   */
  client: string | null;
  /** The client's messages reviewed together, oldest first. Empty before the first review. */
  turns: string[];
  status: ChatStatus;
  /** Shown above the paste box when the first review failed. */
  error: string | null;
  result: ReviewResult | null;
  /** The brief, checklist and questions as the user edited them. Rebuilt from each new result. */
  draft: Draft | null;
  tab: ResultTab;
  /** The reply box under the message. */
  reply: string;
  /** A reply (or Try again) is being reviewed. The last result stays on screen meanwhile. */
  updating: boolean;
  /** Why the last reply or Try again failed. The reply stays in its box. */
  updateError: string | null;
  /** What the running (or last failed) update is: a reply, or Try again. Null when none. */
  updateKind: "reply" | "again" | null;
  /** The request whose answer is awaited. Any other answer is old and ignored. */
  pending: { token: string; kind: SendKind } | null;
  /** Counts finished reviews. */
  round: number;
  /** The last round the user has seen. A higher `round` means a result arrived that is not seen yet. */
  seenRound: number;
}

export interface ChatsState {
  chats: Chat[];
  activeId: string;
}

export type ChatsAction =
  | { type: "new"; id: string }
  | { type: "open"; id: string }
  | { type: "remove"; id: string; fallbackId: string }
  /** `wasActive`: it was the open chat when deleted. Only then does Undo open it again. */
  | { type: "restore"; chat: Chat; index: number; wasActive?: boolean }
  | { type: "setText"; id: string; text: string }
  | { type: "setClient"; id: string; client: string }
  | { type: "setReply"; id: string; text: string }
  | { type: "setTab"; id: string; tab: ResultTab }
  | { type: "draft"; id: string; action: DraftAction }
  | { type: "seen"; id: string }
  | { type: "startAgain"; id: string }
  | { type: "send"; id: string; token: string; kind: SendKind }
  | { type: "answer"; id: string; token: string; outcome: ReviewOutcome }
  /** Logging in: the account's chats come after the chats already open. One with an id that is open is not added. */
  | { type: "load"; chats: Chat[] }
  /** Logging out, or another person logging in: every chat goes, and one fresh empty chat is left. */
  | { type: "reset"; id: string };

/** The first chat's id is fixed, so the page renders the same on the server and in the browser. */
export const FIRST_CHAT_ID = "chat-1";

export function emptyChat(id: string): Chat {
  return {
    id,
    text: "",
    client: null,
    turns: [],
    status: "editing",
    error: null,
    result: null,
    draft: null,
    tab: "review",
    reply: "",
    updating: false,
    updateError: null,
    updateKind: null,
    pending: null,
    round: 0,
    seenRound: 0,
  };
}

export function initialChats(): ChatsState {
  return { chats: [emptyChat(FIRST_CHAT_ID)], activeId: FIRST_CHAT_ID };
}

/** Nothing typed and nothing reviewed. */
export function isEmpty(chat: Chat): boolean {
  return chat.text.trim() === "" && chat.turns.length === 0 && chat.status === "editing";
}

export const TURN_SEPARATOR = "\n\n";

/** The whole conversation as the engine reads it. */
export function conversationText(turns: string[]): string {
  return turns.join(TURN_SEPARATOR);
}

/** Where each turn starts in `conversationText(turns)`. The first is always 0. */
export function turnStarts(turns: string[]): number[] {
  const starts: number[] = [];
  let at = 0;
  for (const turn of turns) {
    starts.push(at);
    at += turn.length + TURN_SEPARATOR.length;
  }
  return starts;
}

/** The text to send for a review of this kind. */
export function requestText(chat: Chat, kind: SendKind): string {
  if (kind === "first") return chat.text.trim();
  if (kind === "reply") return conversationText([...chat.turns, chat.reply.trim()]);
  return chat.turns.length > 0 ? conversationText(chat.turns) : chat.text.trim();
}

/**
 * Round 3: for a pasted chat, who the client is and where the chat ends (later turns are the client's replies).
 * `speakers`: the names in the paste box text (for a first review). Undefined when it is not a chat.
 */
export function chatInput(
  chat: Chat,
  kind: SendKind,
  speakers: string[],
): { client: string; chatEnd: number } | undefined {
  const first = kind === "first" || chat.status !== "done";
  if (first) {
    if (speakers.length === 0) return undefined;
    const client = speakers.find((name) => name === chat.client) ?? speakers[0];
    return { client, chatEnd: chat.text.trim().length };
  }
  const client = chat.result?.chat?.client;
  return client && chat.turns.length > 0 ? { client, chatEnd: chat.turns[0].length } : undefined;
}

/** How long the conversation would be with the reply added. Over MAX_CHARS, the engine refuses it. */
export function replyFits(chat: Chat): boolean {
  return requestText(chat, "reply").length <= MAX_CHARS;
}

// A greeting word must end at a word boundary ("Hiring" is not "Hi"). "Hi sir", "Hello sir/madam" and "Hello team" go
// together. "Dear …" counts only when 1 to 3 words stand before its comma or full stop ("Dear Ajith,"), so "Dear sir I
// need a website. It must have 5 pages." keeps its words.
const GREETING =
  /^(?:(?:hi+|hello|hey|hai|good\s+(?:morning|afternoon|evening))\b(?:\s+(?:there|team|(?:sir|madam)(?:\s*\/\s*(?:sir|madam))?)(?![\w'’]))?[\s,!.:;-]*|dear\s+[^\s,!.:;]+(?:\s+[^\s,!.:;]+){0,2}[,!.:;]\s*)+/i;
const TITLE_LENGTH = 40;
const CHAT_LINE_START =
  /^[\u200e\u200f]?\[?\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?(?:\]\s*|\s+-\s+)(?:[^:]{1,60}:\s*)?/i;

/** A short name for the sidebar: the start of the first message, without a greeting. */
export function chatTitle(chat: Chat): string {
  // A pasted WhatsApp chat starts with a date, a time and a name ("12/12/26, 7:02 pm - Meena: "): skip them.
  const source = (chat.turns[0] ?? chat.text).replace(/\s+/g, " ").trim().replace(CHAT_LINE_START, "");
  const body = source.replace(GREETING, "").trim() || source;
  if (body === "") return "New chat";
  const title = body.charAt(0).toUpperCase() + body.slice(1);
  if (title.length <= TITLE_LENGTH) return title;
  const cut = title.slice(0, TITLE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:!-]+$/, "")}…`;
}

export type VerdictKind = "ready" | "almost" | "open" | "quick";

export interface Verdict {
  kind: VerdictKind;
  /** Questions still in the list. */
  toAsk: number;
  /** Extra questions under "More questions". */
  optional: number;
}

/**
 * Is the project ready to start? Read from the questions the user still has (they can remove answered ones).
 * Ready only when nothing is left at all: if the user emptied the list but "More questions" still holds some,
 * those are the questions left to ask.
 */
export function verdict(result: ReviewResult, draft: Draft): Verdict {
  const listed = draft.questions.length;
  const optional = draft.moreQuestions.length;
  const toAsk = listed > 0 ? listed : optional;
  if (result.mode === "quick") return { kind: "quick", toAsk, optional };
  if (toAsk === 0) return { kind: "ready", toAsk, optional };
  return { kind: toAsk <= 2 ? "almost" : "open", toAsk, optional };
}

/** What the newest reply added: the Confirmed and Unclear points quoted from it. Empty before any reply. */
export function fromLatestReply(chat: Chat): { confirmed: Point[]; unclear: Point[] } {
  const none = { confirmed: [], unclear: [] };
  if (!chat.result || chat.turns.length < 2) return none;
  const from = turnStarts(chat.turns).at(-1)!;
  const quoted = chat.result.points.filter((p) => p.quote !== null && p.quote.start >= from);
  return {
    confirmed: quoted.filter((p) => p.label === "confirmed"),
    unclear: quoted.filter((p) => p.label === "unclear"),
  };
}

/** Which turn a position in `conversationText(turns)` falls in. */
function turnOf(starts: number[], at: number): number {
  let turn = 0;
  while (turn + 1 < starts.length && starts[turn + 1] <= at) turn++;
  return turn;
}

/**
 * Unclear points that a later message answered: a Confirmed point on the same decision is quoted from a later
 * turn, and the engine no longer asks about that decision. Their ids. Empty before any reply.
 */
export function answeredLater(chat: Chat): Set<string> {
  const ids = new Set<string>();
  const result = chat.result;
  if (!result || chat.turns.length < 2) return ids;
  const starts = turnStarts(chat.turns);
  const asked = new Set([...result.questions, ...result.moreQuestions].flatMap((q) => q.decisions));
  const confirmedTurns = result.points
    .filter((p) => p.label === "confirmed" && p.quote !== null)
    .map((p) => ({ decision: p.decision, turn: turnOf(starts, p.quote!.start) }));
  for (const p of result.points) {
    if (p.label !== "unclear" || p.quote === null || asked.has(p.decision)) continue;
    const turn = turnOf(starts, p.quote.start);
    if (confirmedTurns.some((c) => c.decision === p.decision && c.turn > turn)) ids.add(p.id);
  }
  return ids;
}

/** Plain names for what a decision is about, for the "Answered in the reply" list. */
const TOPIC: Record<DecisionId, string> = {
  deliverable: "What you deliver",
  purpose: "What it must do",
  "ordering-payment": "Payment",
  "ordering-delivery": "Delivery or pickup",
  "ordering-upkeep": "Updates",
  "booking-payment": "Booking payment",
  "booking-timetable": "Booking times",
  "login-who": "Who can sign up",
  "blog-who": "Who writes the blog",
  size: "How many",
  deadline: "Deadline",
  content: "Content",
  done: "When it counts as finished",
  look: "Look and feel",
  budget: "Budget",
  hosting: "Domain and hosting",
  other: "Other details",
};

export function topicName(decision: DecisionId, projectType: ReviewResult["projectType"]): string {
  return decision === "size" && projectType === "website" ? "Pages" : TOPIC[decision];
}

/** One Confirmed point in a row: its title, and the client's own words, which tell whether the title starts a sentence. */
export interface AnsweredItem {
  text: string;
  quote: string;
}

export interface AnsweredTopic {
  decision: DecisionId;
  topic: string;
  /** What the client wants on this topic, e.g. "UPI". */
  items: AnsweredItem[];
  /** What the client does not want on this topic, e.g. "Delivery". */
  excluded: AnsweredItem[];
}

export interface ReplySummary {
  /** What the newest reply confirmed, one entry per topic, in checklist order. Empty before any reply. */
  answered: AnsweredTopic[];
  /** The questions still to ask: the list, or "More questions" when the user emptied the list. */
  toAsk: DraftQuestion[];
}

/**
 * The topic of a row. Domain and hosting share one decision: while a question about one of them is still to ask, the
 * row must not say that one is settled. The engine's question says which half is open. When it asks about both (the
 * reply only named "hostinger.in", which may be either), the row says so.
 */
function rowTopic(decision: DecisionId, chat: Chat & { result: ReviewResult }, toAsk: DraftQuestion[]): string {
  const topic = topicName(decision, chat.result.projectType);
  if (decision !== "hosting") return topic;
  const open = [...chat.result.questions, ...chat.result.moreQuestions]
    .filter((q) => q.decisions.includes("hosting") && toAsk.some((shown) => shown.id === q.id))
    .map((q) => q.text)
    .join(" ");
  if (open === "") return topic;
  if (!/domain/i.test(open)) return "Domain";
  return /hosting/i.test(open) ? "Domain or hosting" : "Hosting";
}

/** The whole answer to "what did the reply settle, and what is left?", in plain words. */
export function replySummary(chat: Chat & { result: ReviewResult; draft: Draft }): ReplySummary {
  const { questions, moreQuestions } = chat.draft;
  const toAsk = questions.length > 0 ? questions : moreQuestions;
  const groups = new Map<DecisionId, { items: AnsweredItem[]; excluded: AnsweredItem[] }>();
  for (const point of fromLatestReply(chat).confirmed) {
    const group = groups.get(point.decision) ?? { items: [], excluded: [] };
    const list = point.exclusion ? group.excluded : group.items;
    if (!list.some((item) => item.text === point.title)) {
      list.push({ text: point.title, quote: point.quote?.text ?? point.title });
    }
    groups.set(point.decision, group);
  }
  const answered = DECISION_IDS.filter((d) => groups.has(d)).map((decision) => {
    const { items, excluded } = groups.get(decision)!;
    return { decision, topic: rowTopic(decision, chat, toAsk), items, excluded };
  });
  return { answered, toAsk };
}

/** One short line for the sidebar under the chat's title. */
export function chatStatusLine(chat: Chat): string {
  if (chat.updating && chat.updateKind === "reply") return "Checking the reply…";
  if (chat.status === "working" || chat.updating) return "Reviewing…";
  if (chat.status === "failed") return "Review failed";
  if (chat.status === "editing") return chat.text.trim() === "" ? "Empty" : "Not reviewed yet";
  if (!chat.result || !chat.draft) return "";
  const v = verdict(chat.result, chat.draft);
  if (v.kind === "quick") return "Quick check only";
  if (v.kind === "ready") return "Good to go";
  return `${v.toAsk} ${v.toAsk === 1 ? "question" : "questions"} to ask`;
}

/** Changes one chat. Unknown ids change nothing: a chat may be deleted while its review is still running. */
function update(state: ChatsState, id: string, change: (chat: Chat) => Chat): ChatsState {
  if (!state.chats.some((chat) => chat.id === id)) return state;
  return { ...state, chats: state.chats.map((chat) => (chat.id === id ? change(chat) : chat)) };
}

function withResult(chat: Chat, result: ReviewResult): Chat {
  return {
    ...chat,
    status: "done",
    error: null,
    result,
    draft: createDraft(result),
    tab: "review",
    updating: false,
    updateError: null,
    updateKind: null,
    pending: null,
    round: chat.round + 1,
  };
}

export function chatsReducer(state: ChatsState, action: ChatsAction): ChatsState {
  switch (action.type) {
    case "new": {
      // Never pile up empty chats: reuse one if there is one.
      const empty = state.chats.find(isEmpty);
      if (empty) return { ...state, activeId: empty.id };
      return { chats: [emptyChat(action.id), ...state.chats], activeId: action.id };
    }
    case "open":
      return state.chats.some((chat) => chat.id === action.id) ? { ...state, activeId: action.id } : state;
    case "remove": {
      const index = state.chats.findIndex((chat) => chat.id === action.id);
      if (index < 0) return state;
      const chats = state.chats.filter((chat) => chat.id !== action.id);
      if (chats.length === 0) return { chats: [emptyChat(action.fallbackId)], activeId: action.fallbackId };
      if (state.activeId !== action.id) return { ...state, chats };
      return { chats, activeId: chats[Math.min(index, chats.length - 1)].id };
    }
    case "restore": {
      if (state.chats.some((chat) => chat.id === action.chat.id)) return state;
      // Its review answer (if any) was dropped while it was deleted, so nothing is running for it any more.
      const wasFirstReview = action.chat.status === "working";
      const wasUpdating = action.chat.updating;
      const chat: Chat = {
        ...action.chat,
        pending: null,
        updating: false,
        updateKind: wasUpdating ? null : action.chat.updateKind,
        status: wasFirstReview ? "editing" : action.chat.status,
        turns: wasFirstReview ? [] : action.chat.turns,
      };
      // An untouched empty chat that replaced it goes away again.
      const others = state.chats.filter((c) => !(isEmpty(c) && state.chats.length === 1));
      const chats = [...others];
      chats.splice(Math.min(action.index, chats.length), 0, chat);
      // Undo opens the chat again only if it was the open one, or if the chat that was open is gone.
      const keepOpen = action.wasActive === false && chats.some((c) => c.id === state.activeId);
      return { chats, activeId: keepOpen ? state.activeId : chat.id };
    }
    case "setText":
      return update(state, action.id, (chat) =>
        chat.status === "editing" || chat.status === "failed"
          ? { ...chat, text: action.text, status: "editing", error: null }
          : chat,
      );
    case "setClient":
      return update(state, action.id, (chat) => (chat.status === "editing" || chat.status === "failed" ? { ...chat, client: action.client } : chat));
    case "setReply":
      return update(state, action.id, (chat) =>
        chat.updating
          ? chat
          : // Typing a reply wipes only a failed reply's message. The reason a Try again failed stays until it is tried again.
            { ...chat, reply: action.text, updateError: chat.updateKind === "reply" ? null : chat.updateError },
      );
    case "setTab":
      return update(state, action.id, (chat) => ({ ...chat, tab: action.tab }));
    case "draft":
      // While a reply is checked, the draft is about to be rebuilt, so an edit now would be lost: refuse it.
      return update(state, action.id, (chat) =>
        chat.draft && !chat.updating ? { ...chat, draft: draftReducer(chat.draft, action.action) } : chat,
      );
    case "seen":
      return update(state, action.id, (chat) => (chat.seenRound === chat.round ? chat : { ...chat, seenRound: chat.round }));
    case "startAgain":
      // Back to the paste box, with the whole conversation in it (and a reply typed but not sent), so nothing the
      // client said is lost.
      return update(state, action.id, (chat) => {
        const turns = chat.reply.trim() === "" ? chat.turns : [...chat.turns, chat.reply.trim()];
        return {
          ...emptyChat(chat.id),
          text: turns.length > 0 ? conversationText(turns) : chat.text,
          client: chat.result?.chat?.client ?? chat.client,
          round: chat.round,
          seenRound: chat.round,
        };
      });
    case "send":
      return update(state, action.id, (chat) => {
        // A reply with nothing in it is not a reply. (The screen blocks it too.)
        if (action.kind === "reply" && chat.reply.trim() === "") return chat;
        const pending = { token: action.token, kind: action.kind };
        if (action.kind === "first") {
          return { ...chat, turns: [chat.text.trim()], status: "working", error: null, pending };
        }
        if (chat.status !== "done") {
          // "again" after a failed first review is the same as a first review.
          return { ...chat, turns: [chat.text.trim()], status: "working", error: null, pending: { ...pending, kind: "first" } };
        }
        return { ...chat, updating: true, updateError: null, updateKind: action.kind, pending };
      });
    case "answer":
      return update(state, action.id, (chat) => {
        if (chat.pending?.token !== action.token) return chat;
        const { kind } = chat.pending;
        const { outcome } = action;
        if (kind === "first") {
          return outcome.ok
            ? withResult(chat, outcome.result)
            : { ...chat, status: "failed", error: outcome.message, turns: [], pending: null };
        }
        if (!outcome.ok) return { ...chat, updating: false, updateError: outcome.message, pending: null };
        if (kind === "reply") {
          return { ...withResult(chat, outcome.result), turns: [...chat.turns, chat.reply.trim()], reply: "" };
        }
        return withResult(chat, outcome.result);
      });
    case "load": {
      // The open chats stay on top and the open chat stays open, empty or not. An id is never shown twice.
      const seen = new Set(state.chats.map((chat) => chat.id));
      const added = action.chats.filter((chat) => !seen.has(chat.id) && seen.add(chat.id));
      return added.length === 0 ? state : { ...state, chats: [...state.chats, ...added] };
    }
    case "reset":
      return { chats: [emptyChat(action.id)], activeId: action.id };
  }
}
