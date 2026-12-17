/**
 * THE SHARED CONTRACT between Person 1 (engine) and Person 2 (screen).
 *
 * This file is identical in both folders. Do not edit it alone: if it must
 * change, both people agree first and both make the same edit.
 */

export const MAX_CHARS = 5000;
export const MAX_QUESTIONS = 7;

export type Label = "confirmed" | "unclear" | "missing";

export type Category =
  | "deliverables"
  | "features"
  | "constraints"
  | "dates"
  | "responsibilities"
  | "look";

/** The decisions a project needs, in priority order. */
export const DECISION_IDS = [
  "deliverable",
  "purpose",
  "ordering-payment",
  "ordering-delivery",
  "ordering-upkeep",
  "booking-payment",
  "booking-timetable",
  "login-who",
  "blog-who",
  "size",
  "deadline",
  "content",
  "done",
  "look",
  "budget",
  "hosting",
  "other",
] as const;

export type DecisionId = (typeof DECISION_IDS)[number];

/**
 * A piece of the client's own words.
 * Always true: original.slice(quote.start, quote.end) === quote.text
 */
export interface Quote {
  text: string;
  start: number;
  end: number;
}

export interface Point {
  id: string;
  label: Label;
  category: Category;
  decision: DecisionId;
  /** Short name of the point, e.g. "Online ordering". */
  title: string;
  /** One line saying why it has this label. */
  reason: string;
  /** null only when label is "missing". */
  quote: Quote | null;
  /** true when the client said they do NOT want this ("no login needed"). */
  exclusion: boolean;
}

/** A point the AI proposed that our code refused or weakened. */
export interface Rejection {
  title: string;
  /** What the AI claimed the client wrote, if it claimed anything. */
  quote: string | null;
  reason: string;
}

/** "Checked by code: AI proposed 9 points, 8 verified, 1 rejected." */
export interface Receipt {
  /** Always verified + rejected.length */
  proposed: number;
  verified: number;
  rejected: Rejection[];
  /** Verified, but moved from Confirmed to Unclear. Included in `verified`. */
  downgraded: Rejection[];
}

/** The brief's fields, in the order they appear. */
export const BRIEF_FIELD_IDS = [
  "deliverables",
  "purpose",
  "size",
  "deadline",
  "responsibilities",
  "done",
  "look",
  "budget",
  "exclusions",
  "other",
  "canwait",
] as const;

export type BriefFieldId = (typeof BRIEF_FIELD_IDS)[number];

/** client: backed by a quote. tbc: "To be confirmed". none: "None stated". */
export type LineSource = "client" | "tbc" | "none";

export interface BriefLine {
  id: string;
  text: string;
  source: LineSource;
  /** The client's words behind this line, or null. */
  quote: string | null;
}

export interface BriefField {
  id: BriefFieldId;
  heading: string;
  lines: BriefLine[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  quote: string;
}

export interface Question {
  id: string;
  text: string;
  decisions: DecisionId[];
}

/**
 * Round 3: in a pasted chat, something the freelancer (the user) suggested. Never a fact: it is settled only when
 * the client's own words confirm that decision.
 */
export interface Proposal {
  id: string;
  decision: DecisionId;
  title: string;
  /** The freelancer's own words. original.slice(quote.start, quote.end) === quote.text */
  quote: Quote;
  /** true when the client's own words confirm this decision. */
  settled: boolean;
}

/** What POST /api/review returns with status 200. */
export interface ReviewResult {
  /** "quick" means the AI was unavailable and only our rules ran. */
  mode: "full" | "quick";
  /** Banner to show above the result, or null. */
  notice: string | null;
  /** Exactly what the user pasted. Never changed. */
  original: string;
  projectType: "website" | "general";
  summary: { confirmed: number; unclear: number; missing: number };
  /** null in quick mode, because the AI proposed nothing. */
  receipt: Receipt | null;
  /** Confirmed first, then unclear, then missing. */
  points: Point[];
  /** In BRIEF_FIELD_IDS order. "other" appears only when it has lines. */
  brief: BriefField[];
  checklist: ChecklistItem[];
  /** At most MAX_QUESTIONS, most important first. */
  questions: Question[];
  moreQuestions: Question[];
  /** Round 3. Only for a pasted chat: who the client is, and every name in the chat. */
  chat?: { client: string; speakers: string[] };
  /** Round 3. Only for a pasted chat: what the freelancer suggested, in the order they wrote it. */
  proposals?: Proposal[];
}

/** What POST /api/review receives. */
export interface ReviewRequest {
  text: string;
  /** Round 3. For a pasted chat: the client's name as written in the chat. */
  client?: string;
  /** Round 3. Where the pasted chat ends. Text after it (replies pasted later) is the client's. */
  chatEnd?: number;
}

export type ReviewErrorCode =
  | "empty"
  | "too_long"
  | "rate_limited"
  | "bad_request";

/** What POST /api/review returns with status 400 or 429. */
export interface ReviewError {
  error: { code: ReviewErrorCode; message: string };
}

export interface VagueHit {
  /** The client's spelling, e.g. "ASAP". */
  word: string;
  start: number;
  end: number;
  /** Why the word is risky, in one line. */
  why: string;
}

/** Instant checks that run in the browser while the user types. */
export interface QuickScan {
  vague: VagueHit[];
  looksLikeThread: boolean;
  looksLikeProject: boolean;
  /** Round 3. The names in a pasted chat, in the order each first wrote. Empty when it is not a chat. */
  speakers?: string[];
}

/** The two functions the engine gives the screen. See src/plug/. */
export type HandleReview = (request: Request) => Promise<Response>;
export type RunQuickScan = (text: string) => QuickScan;
