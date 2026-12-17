/**
 * Check every point the AI proposes (RULES.md sections 3, 6, 7 and 8). Plain code, no AI.
 * Quotes are looked for in the masked text, because that is what the AI saw, and always cut from the
 * original, so original.slice(quote.start, quote.end) === quote.text for every point.
 * Never log anything here: the message is the client's text.
 */
import type { Category, DecisionId, Point, Quote, Receipt, Rejection } from "@/contract";
import type { AiPoint } from "./ai-point";
import { clauseSignal, type ClauseSignal } from "./clauses";
import { ALL_CONTENT, ANSWERS, CONTENT_ITEMS, DECISIONS } from "./decisions";
import { findQuotes } from "./quote";
import { maskContacts, splitSentences, type Sentence } from "./text";
import { findVague, VAGUE_WHY, type VagueDecision, type VagueMatch } from "./vague";

// ---------------------------------------------------------------------------------------------
// Reasons (section 3)
// ---------------------------------------------------------------------------------------------

const STATED = "Stated in the client's own words.";
const EXCLUDED = "The client says they do not want this.";
export const NOT_IN_MESSAGE = "These words are not in the message.";
const ONLY_HIDDEN = "These words are contact details, which are hidden.";
const OTHER_WHY = "This could be read more than one way.";
const NO_WHO = "It does not say who does this.";
const BARE_OK = "A bare 'ok' doesn't say what was agreed.";
const SIGNAL_WHY: Record<ClauseSignal, string> = {
  hedge: "The client has not decided yet.",
  negation: "The sentence says no or not, so please check.",
  option: "The client gives more than one choice.",
};

const isVagueDecision = (d: DecisionId): d is VagueDecision => d in VAGUE_WHY;
const decisionWhy = (d: DecisionId) => (isVagueDecision(d) ? VAGUE_WHY[d] : OTHER_WHY);

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

interface Ctx {
  original: string;
  masked: string;
  sentences: Sentence[];
  vague: VagueMatch[];
}

const APOSTROPHES = /[‘’ʼ]/g;
const WORD = /[\p{L}\p{M}\p{N}]+(?:['‘’ʼ][\p{L}\p{M}\p{N}]+)*/gu;

/** Lower case words, with curly apostrophes made straight. */
const wordsOf = (text: string) => (text.match(WORD) ?? []).map((w) => w.toLowerCase().replace(APOSTROPHES, "'"));

/** For comparing what two quotes say: capitals, quote marks and spaces do not count. */
const fold = (text: string) => text.toLowerCase().replace(APOSTROPHES, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

const cut = (ctx: Ctx, start: number, end: number): Quote => ({ text: ctx.original.slice(start, end), start, end });

const sentenceOf = (ctx: Ctx, q: Quote): Sentence | undefined =>
  ctx.sentences.find((s) => s.start <= q.start && q.end <= s.end);

const LINE_BREAKS = ["\n", "\r", "\u2028", "\u2029"];
/** Only the words next to a quote matter, so "before" and "after" stop 100 characters away. */
const REACH = 100;

/**
 * The masked message before `at` and after `to`. "After" stops at the end of the quote's sentence.
 * "Before" stops only at a line break, so a limit before a full stop that does end a sentence is still
 * seen ("under Rs. 5000" is one sentence, but the AI may still name the wrong one).
 */
function around(ctx: Ctx, q: Quote, at: number, to: number): { before: string; after: string } {
  const s = sentenceOf(ctx, q);
  const head = ctx.masked.slice(Math.max(0, at - REACH), at);
  const lineBreak = Math.max(...LINE_BREAKS.map((c) => head.lastIndexOf(c)));
  const end = Math.min(s?.end ?? ctx.masked.length, to + REACH);
  return { before: head.slice(lineBreak + 1), after: ctx.masked.slice(to, Math.max(to, end)) };
}

const vagueIn = (ctx: Ctx, q: Quote) => ctx.vague.filter((v) => v.start >= q.start && v.end <= q.end);

/** A hedge, negation or option reason comes before a vague word's reason, which comes before the decision's. */
function unclearReason(ctx: Ctx, q: Quote, decision: DecisionId): string {
  const signal = clauseSignal(ctx.masked, q);
  if (signal) return SIGNAL_WHY[signal];
  const vague = vagueIn(ctx, q)[0];
  return vague ? VAGUE_WHY[vague.decision] : decisionWhy(decision);
}

// ---------------------------------------------------------------------------------------------
// Step 3: cut a Confirmed quote at its vague words
// ---------------------------------------------------------------------------------------------

const EDGE_WORDS = new Set(["a", "an", "the", "and", "very", "really", "so", "that", "that's", "is"]);

/** A vague word joined by a dash takes the rest of that word with it ("ultra-modern", "modern-looking"). */
function widen(text: string, v: VagueMatch): [number, number] {
  let start = v.start;
  let end = v.end;
  while (text[start - 1] === "-" && /[\p{L}\p{N}]/u.test(text[start - 2] ?? "")) {
    start -= 1;
    while (/[\p{L}\p{M}\p{N}]/u.test(text[start - 1] ?? "")) start -= 1;
  }
  while (text[end] === "-" && /[\p{L}\p{N}]/u.test(text[end + 1] ?? "")) {
    end += 1;
    while (/[\p{L}\p{M}\p{N}]/u.test(text[end] ?? "")) end += 1;
  }
  return [start, end];
}

/** Trims a, an, the, ... (and any marks) off both ends of text[a, b). Null when nothing is left. */
function trimEdges(text: string, a: number, b: number, edges: Set<string> = EDGE_WORDS): [number, number] | null {
  const tokens = [...text.slice(a, b).matchAll(WORD)];
  const keep = (t: RegExpExecArray | RegExpMatchArray) => !edges.has(t[0].toLowerCase().replace(APOSTROPHES, "'"));
  const first = tokens.findIndex(keep);
  if (first < 0) return null;
  const last = tokens.findLastIndex(keep);
  return [a + tokens[first].index!, a + tokens[last].index! + tokens[last][0].length];
}

/** Words next to hidden contacts that say nothing on their own: "call", "mail me at", "my number is". */
const CONTACT_EDGE_WORDS = new Set([
  ...EDGE_WORDS, "to", "at", "on", "or", "via", "me", "us", "my", "call", "mail", "email", "phone", "whatsapp", "number", "no",
]);

/**
 * The longest piece of the quote that is the client's own words, not hidden contact details, trimmed
 * to whole words. "contact form to xxxx@xxxxxx.xxx" gives "contact form". Null when nothing is left.
 */
function unhiddenPart(ctx: Ctx, q: Quote): Quote | null {
  const isWordChar = (i: number) => /[\p{L}\p{M}\p{N}]/u.test(ctx.masked[i] ?? "");
  let best: [number, number] | null = null;
  let from = q.start;
  for (let i = q.start; i <= q.end; i++) {
    if (i < q.end && ctx.masked[i] === ctx.original[i]) continue;
    // Never keep part of a word that is partly hidden ("x" of "xavier@...").
    let a = from;
    let b = i;
    while (b > a && i < q.end && isWordChar(b - 1) && isWordChar(b)) b--;
    while (a < b && a > q.start && isWordChar(a - 1) && isWordChar(a)) a++;
    const piece = a < b ? trimEdges(ctx.masked, a, b, CONTACT_EDGE_WORDS) : null;
    if (piece && (!best || piece[1] - piece[0] > best[1] - best[0])) best = piece;
    from = i + 1;
  }
  return best ? cut(ctx, best[0], best[1]) : null;
}

/** The longest piece of the quote left between its vague words, or null. */
function longestPiece(ctx: Ctx, q: Quote, inside: VagueMatch[]): Quote | null {
  const pieces: [number, number][] = [];
  let from = q.start;
  for (const v of inside) {
    const [start, end] = widen(ctx.masked, v);
    pieces.push([from, Math.max(from, start)]);
    from = Math.max(from, end);
  }
  pieces.push([from, q.end]);
  let best: [number, number] | null = null;
  for (const [a, b] of pieces) {
    const piece = a < b ? trimEdges(ctx.masked, a, Math.min(b, q.end)) : null;
    if (piece && (!best || piece[1] - piece[0] > best[1] - best[0])) best = piece;
  }
  return best ? cut(ctx, best[0], best[1]) : null;
}

// ---------------------------------------------------------------------------------------------
// Step 5: not having something, or not now, is not the same as not wanting it
// ---------------------------------------------------------------------------------------------

const NEVER_EXCLUDED = new Set<DecisionId>(["deadline", "size", "content", "done", "budget", "hosting"]);
// "has", "had", "haven't" and the rest are our addition: they say the same as "have".
const NOT_NOW = new Set([
  "have", "has", "had", "having", "haven't", "havent", "hasn't", "hasnt", "hadn't", "hadnt",
  "yet", "now", "currently", "later", "abhi", "abi", "filhal", "filhaal", "initially", "first", "phase", "stage", "v1",
]);
const NOT_NOW_PHRASES = ["for starters", "this time", "for the time being", "to start with", "to begin with", "for the moment"];
/** Tamil "ippo", "ippa", "ippodhaiku", "ippothaiku": now, for now. */
const TAMIL_NOW = /^ipp[oa]/;

/**
 * Judgement call: "its clause" is read as the quote's whole sentence. A "no" often reaches a clause from
 * an earlier one ("We don't have login, payments"), so a smaller window could miss the "have".
 */
function saysNotNow(ctx: Ctx, q: Quote): boolean {
  const s = sentenceOf(ctx, q);
  const words = wordsOf(s ? s.text : ctx.masked.slice(q.start, q.end));
  const joined = ` ${words.join(" ")} `;
  return words.some((w) => NOT_NOW.has(w) || TAMIL_NOW.test(w)) || NOT_NOW_PHRASES.some((p) => joined.includes(` ${p} `));
}

// ---------------------------------------------------------------------------------------------
// Step 6: the evidence check (section 6)
// ---------------------------------------------------------------------------------------------

const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
const NUMBER = new RegExp(`\\p{Nd}+(?:[.,:/\\-]\\p{Nd}+)*|(?<![\\p{L}\\p{N}])(?:${NUMBER_WORDS})(?![\\p{L}\\p{N}])`, "giu");
const HAS_NUMBER_WORD = new RegExp(`(?<![\\p{L}\\p{N}])(?:${NUMBER_WORDS})(?![\\p{L}\\p{N}])`, "iu");
const HAS_DIGIT = /\p{Nd}/u;

const APPROX = new Set([
  "about", "around", "approximately", "approx", "aprox", "appx", "abt", "roughly", "nearly",
  "lagbhag", "lagbag", "kareeb", "karib", "takriban", "kittathatta",
]);
const MONTHS = [
  "jan", "january", "feb", "february", "mar", "march", "apr", "april", "may", "jun", "june", "jul", "july",
  "aug", "august", "sep", "sept", "september", "oct", "october", "nov", "november", "dec", "december",
];
/** Words that may sit between an approximate word and its number: "around Rs. 15000", "about Jan 20". */
const SKIP_BEFORE_NUMBER = new Set(["rs", "inr", "usd", "rupees", "rupee", "the", ...MONTHS]);
const CURRENCY_SIGN = /[₹$€£]$/u;

/** Where the "about", "around" or "~" that hedges the number after `text` starts, or null. */
function approxStart(text: string): number | null {
  let rest = text;
  for (let i = 0; i < 5; i++) {
    rest = rest.trimEnd();
    if (rest.endsWith("~")) return rest.length - 1;
    if (CURRENCY_SIGN.test(rest)) {
      rest = rest.slice(0, -1);
      continue;
    }
    const m = rest.match(/(?<![\p{L}\p{N}])(\p{L}+)\.?$/u);
    if (!m) return null;
    const word = m[1].toLowerCase();
    if (APPROX.has(word)) return m.index!;
    if (!SKIP_BEFORE_NUMBER.has(word)) return null;
    rest = rest.slice(0, rest.length - m[0].length);
  }
  return null;
}
const approximateBefore = (text: string) => approxStart(text) !== null;

/** Judgement call: "5000 approx" or "5000ish" leaves the amount just as open as "approx 5000". */
const APPROX_AFTER =
  /^(?:\s*(?:approx(?:imately)?|aprox|appx|roughly|around|or\s+so|odd|ke\s+aas\s*paas|ke\s+aspaas|ke\s+kareeb|ke\s+karib|kitta|kittathatta)|-?ish)(?![\p{L}\p{N}])/iu;

/** About, around, ... or ~ straight before a number, even outside the quote or after a currency sign. */
function approximate(ctx: Ctx, q: Quote): boolean {
  const body = ctx.masked.slice(q.start, q.end);
  for (const m of body.matchAll(NUMBER)) {
    const at = q.start + m.index;
    const { before, after } = around(ctx, q, at, at + m[0].length);
    if (approximateBefore(before) || APPROX_AFTER.test(after)) return true;
  }
  return APPROX_AFTER.test(around(ctx, q, q.start, q.end).after);
}

/**
 * An Unclear quote that leaves out the hedge next to its number ("15,000 rupees" for "around 15,000 rupees") looks
 * exact. This is the quote with the hedge word taken in, cut from the original, or the quote itself when there is
 * nothing to add. It never leaves the sentence or reaches into hidden contact details.
 */
function withHedge(ctx: Ctx, q: Quote): Quote {
  let start = q.start;
  for (const m of ctx.masked.slice(q.start, q.end).matchAll(NUMBER)) {
    const at = q.start + m.index;
    const { before } = around(ctx, q, at, at + m[0].length);
    const hedge = approxStart(before);
    if (hedge !== null) start = Math.min(start, at - before.length + hedge);
  }
  // A hedge right after the quote belongs to it too ("5000 approx"), but "5000 around December" is about December.
  const { after } = around(ctx, q, q.start, q.end);
  const tail = after.match(APPROX_AFTER)?.[0] ?? "";
  const aboutNext = /(?:around|roughly)$/iu.test(tail) && /^\s*[\p{L}\p{N}]/u.test(after.slice(tail.length));
  const end = q.end + (aboutNext ? 0 : tail.length);
  if (start === q.start && end === q.end) return q;
  const wider = cut(ctx, start, end);
  const intact = ctx.masked.slice(start, end) === ctx.original.slice(start, end);
  return intact && sentenceOf(ctx, wider) ? wider : q;
}

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = "(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?";
const DAY_MONTH = new RegExp(`(?<![\\p{L}\\p{N}])${DAY}(?:[\\s.\\-/]*of)?[\\s.\\-/]*${MONTH}\\.?(?![\\p{L}])`, "iu");
const MONTH_DAY = new RegExp(`(?<![\\p{L}])${MONTH}\\.?[\\s.\\-/,]*${DAY}(?![\\p{L}\\p{N}])`, "iu");
const NUMERIC_DATE = /(?<![\p{N}./-])(\p{Nd}{1,4})([./-])(\p{Nd}{1,2})(?:\2(\p{Nd}{2,4}))?(?![\p{N}]|[./-]\p{N})/gu;

/** 20/12 and 12/12 read only one way; 10/12 could be day first or month first. */
function numericDateIsClear(a: string, b: string, c: string | undefined): boolean {
  const x = Number(a);
  const y = Number(b);
  if (a.length === 4) return c !== undefined && y >= 1 && y <= 12 && Number(c) >= 1 && Number(c) <= 31;
  if (a.length === 3) return false;
  const dayFirst = x >= 1 && x <= 31 && y >= 1 && y <= 12;
  const monthFirst = x >= 1 && x <= 12 && y >= 1 && y <= 31;
  if (dayFirst && monthFirst) return x === y;
  return dayFirst || monthFirst;
}

const DAY_RANGE = new RegExp(
  `(?<![\\p{N}./-])\\p{Nd}{1,2}(?:st|nd|rd|th)?\\s*(?:[-–—]|to|till|until)\\s*\\p{Nd}{1,2}(?:st|nd|rd|th)?(?![\\p{N}])\\s*(?:of\\s+)?${MONTH}(?![\\p{L}])`,
  "iu",
);

/** "10-15 days", "10.30 am", "6-7 pm today": a number of days or a time, not a date. */
const NOT_A_DATE_AFTER =
  /^\s*(?:days?|din|weeks?|wks?|months?|years?|yrs?|hrs?|hours?|mins?|minutes?|am|pm|a\.m|p\.m|today|tomorrow|tonight|o'?clock|baje)(?![\p{L}])/iu;
/** "Jan 2nd week" is a week, not a day. */
const WEEK_AFTER = /^\s*(?:week|wk|half|fortnight)/iu;

/**
 * Exactly one day with a month. Judgement call: a range or two dates ("20-25 Jan", "20 Jan – 25 Jan")
 * is a choice, not a date. `after` is the rest of the sentence, so "10-15" before "days" is not a date.
 */
function hasDayAndMonth(text: string, after: string): boolean {
  if (DAY_RANGE.test(text)) return false;
  const rest = (end: number) => text.slice(end) + after;
  const found: [number, number][] = [];
  const note = (start: number, end: number) => {
    if (!found.some(([a, b]) => start < b && a < end)) found.push([start, end]);
  };
  for (const re of [DAY_MONTH, MONTH_DAY]) {
    for (const m of text.matchAll(new RegExp(re.source, "giu"))) {
      const end = m.index + m[0].length;
      if (!WEEK_AFTER.test(rest(end))) note(m.index, end);
    }
  }
  for (const m of text.matchAll(NUMERIC_DATE)) {
    const end = m.index + m[0].length;
    const time = m[2] === "." && m[4] === undefined; // "10.30" is a time
    if (!time && !NOT_A_DATE_AFTER.test(rest(end)) && numericDateIsClear(m[1], m[3], m[4])) note(m.index, end);
  }
  return found.length === 1;
}

/** Judgement call: "5-6 pages", "5/6 pages" and "5 se 6 pages" are a choice, like "5 or 6 pages". */
const NUMBER_RANGE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\p{Nd}+|${NUMBER_WORDS})\\s*(?:[-–—/]|to|till|se|ya)\\s*(?:\\p{Nd}+|${NUMBER_WORDS})(?![\\p{L}\\p{N}])` +
    `|(?<![\\p{L}])between\\s+(?:\\p{Nd}+|${NUMBER_WORDS})\\s+and\\s+(?:\\p{Nd}+|${NUMBER_WORDS})(?![\\p{L}\\p{N}])`,
  "iu",
);

// One end of a range or a choice: "15k to [20k]", "between 15000 and [20000]", "[15k] - 20k", "3 [4 pages]".
const NUM = `(?:\\p{Nd}+(?:[.,]\\p{Nd}+)*(?:k|l|st|nd|rd|th)?|${NUMBER_WORDS})`;
const MONEY = "(?:(?:₹|\\$|rs\\.?|inr|rupees?)\\s*)?";
const JOIN = "(?:to|till|until|se|ya|or|illana|[-–—/])";
const UNIT = "(?:pages?|screens?|designs?|posts?|thousand|lakhs?|rupees|days?|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)";
const RANGE_BEFORE = new RegExp(
  `(?:(?<![\\p{L}\\p{N}])${NUM}\\s*(?:(${UNIT})\\.?\\s*)?${MONEY}${JOIN}` +
    `|(?<![\\p{L}\\p{N}])between\\s*${MONEY}${NUM}\\s*${MONEY}and` +
    `|(?<![\\p{L}\\p{N}])between)\\s*${MONEY}$` +
    `|(?<![\\p{L}\\p{N}.,:/-])\\p{Nd}+\\s+$`,
  "iu",
);
const RANGE_AFTER = new RegExp(`^\\s*${MONEY}${JOIN}\\s*${MONEY}${NUM}(?![\\p{L}\\p{N}])`, "iu");
const ENDS_WITH_NUMBER = new RegExp(`(?:\\p{Nd}(?:k|l|st|nd|rd|th)?|(?<![\\p{L}])(?:${NUMBER_WORDS}))$`, "iu");
const singular = (word: string) => word.toLowerCase().replace(/s$/, "");

function oneEndOfRange(ctx: Ctx, q: Quote): boolean {
  const body = ctx.masked.slice(q.start, q.end);
  const { before, after } = around(ctx, q, q.start, q.end);
  const m = before.match(RANGE_BEFORE);
  // A unit between the other number and the join ("5 pages to") must be the quote's own unit.
  if (m && STARTS_WITH_NUMBER.test(body) && (!m[1] || wordsOf(body).some((w) => singular(w) === singular(m[1])))) return true;
  const tail = after.match(RANGE_AFTER);
  if (!tail) return false;
  if (ENDS_WITH_NUMBER.test(body)) return true;
  // "20 Jan to 25 Jan", "5 pages to 6 pages": the same last word after the other number.
  const last = body.match(/(\p{L}+)\.?$/u)?.[1];
  const next = after.slice(tail[0].length).match(/^\s*(\p{L}+)/u)?.[1];
  return last !== undefined && next !== undefined && singular(last) === singular(next);
}

// A start date, or a date some days before another one, is not the deadline.
const START_DATE_BEFORE = /(?<![\p{L}])(?:after|post|starting|starting\s+from|start\s+from)\s*$/iu;
const START_DATE_AFTER =
  /^\s*(?:onwards?|ke\s+baa?d|ke\s+baadh|apram|apparam|appuram|or\s+later|or\s+after|and\s+after)(?![\p{L}])/iu;
const DAYS_BEFORE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\p{Nd}+|a|an|${NUMBER_WORDS}|few|couple(?:\\s+of)?)\\s*(?:days?|din|weeks?|wks?|months?|hrs?|hours?)\\s+(?:before|prior\\s+to|ahead\\s+of)\\s*$`,
  "iu",
);

function notTheDeadline(ctx: Ctx, q: Quote): boolean {
  const { before, after } = around(ctx, q, q.start, q.end);
  return START_DATE_BEFORE.test(before) || START_DATE_AFTER.test(after) || DAYS_BEFORE.test(before);
}

/** "home, about, contact etc." or "home, about...": the client says the list goes on. */
const GOES_ON = /^[\s,]*(?:\.\.\.|…|(?:and|&)\s+(?:more|others)(?![\p{L}]))/iu;
function listGoesOn(ctx: Ctx, q: Quote): boolean {
  const { after } = around(ctx, q, q.start, q.end);
  if (GOES_ON.test(after)) return true;
  const at = q.end + after.match(/^[\s,]*/u)![0].length;
  return ctx.vague.some((v) => v.start === at && v.decision === "size");
}

/**
 * A list of two or more names: "home, about and contact". Judgement call: words that describe a size
 * ("a small and neat site") are not names, so they never make a list.
 */
const LIST_SPLIT = /[,;&/+]|(?<![\p{L}])and(?![\p{L}])/iu;
const NOT_NAMES = new Set([
  "small", "smaller", "big", "bigger", "large", "medium", "short", "long", "little", "tiny", "huge", "basic",
  "mini", "enough", "many", "more", "some", "couple", "lot", "lots",
]);
export function isList(text: string): boolean {
  if (wordsOf(text).some((w) => NOT_NAMES.has(w))) return false;
  return text.split(new RegExp(LIST_SPLIT, "giu")).filter((part) => /\p{L}/u.test(part)).length >= 2;
}

function hasEvidence(ctx: Ctx, q: Quote, decision: "deadline" | "size" | "budget"): boolean {
  if (approximate(ctx, q)) return false;
  const text = ctx.masked.slice(q.start, q.end);
  if (decision === "deadline") return hasDayAndMonth(text, around(ctx, q, q.start, q.end).after);
  if (decision === "budget") return HAS_DIGIT.test(text);
  if (NUMBER_RANGE.test(text)) return false;
  return HAS_DIGIT.test(text) || HAS_NUMBER_WORD.test(text) || isList(text);
}

const CURRENCY = "(?:₹|\\$|rs\\.?|inr)";
const STARTS_WITH_NUMBER = new RegExp(`^(?:${CURRENCY}\\s*)?(?:\\p{Nd}|(?:${NUMBER_WORDS})(?![\\p{L}]))`, "iu");
const LIMIT_BEFORE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:not more th[ae]n|no more th[ae]n|not less th[ae]n|no less th[ae]n|less th[ae]n|more th[ae]n|` +
    `at least|atleast|at most|atmost|up ?to|under|below|above|within|maximum|max|minimum|min|over|from|till|until|before)` +
    `\\s*(?:${CURRENCY}\\s*)?$`,
  "iu",
);
/** Limits after the number, in English, Hindi and Tamil, and amounts per something ("per page", "a month"). */
const LIMIT_AFTER = new RegExp(
  "^(?:\\s*(?:maximum|max|at\\s+max|at\\s+most|at\\s+the\\s+most|minimum|min|at\\s+least|atleast|" +
    "or\\s+less|or\\s+more|or\\s+below|or\\s+above|or\\s+under|or\\s+over|and\\s+above|and\\s+below|and\\s+more|and\\s+less|onwards?|" +
    "se\\s+kam|se\\s+zyada|se\\s+jyada|se\\s+adhik|se\\s+pehle|se\\s+pahle|ke\\s+pehle|ke\\s+andar|tak|" +
    "kulla|ku\\s+mela|ku\\s+kela|ku\\s+kammi|munnadi|ku\\s+munnadi|" +
    "monthly|yearly|annually|weekly|daily|each|per\\s+\\p{L}+|" +
    "(?:a|an|every)\\s+(?:month|year|week|day|page|hour|piece|item|post|design)s?)(?![\\p{L}\\p{N}])" +
    "|\\s*/\\s*(?:month|mo|year|yr|week|wk|day|page|hr|hour)(?![\\p{L}\\p{N}])|\\+)",
  "iu",
);

/** "5000" must never be stated when the client wrote "under 5000", "5000 max" or "Rs 2000 per page". */
function keepLimits(ctx: Ctx, q: Quote): Quote {
  const { before, after } = around(ctx, q, q.start, q.end);
  let start = q.start;
  let end = q.end;
  if (STARTS_WITH_NUMBER.test(ctx.masked.slice(q.start, q.end))) {
    const m = before.match(LIMIT_BEFORE);
    if (m) start = q.start - before.length + m.index!;
  }
  // Up to three in a row: "Rs 2000 per page max".
  for (let k = 0, rest = after; k < 3; k++) {
    const tail = rest.match(LIMIT_AFTER);
    if (!tail) break;
    end += tail[0].length;
    rest = rest.slice(tail[0].length);
  }
  return start === q.start && end === q.end ? q : cut(ctx, start, end);
}

/**
 * "three pages: Home, Timetable and Contact": the client named the pages, so the quote keeps the names, not only
 * the number. Judgement call: the quote stays as it is unless the rest of the sentence is a plain list of short
 * names (no digits, no vague word, no "etc" or "or") and, when the quote has a number, the list has that many names.
 */
const LIST_INTRO = /^\s*(?::|[-–—]|\()\s*/u;
const LIST_OPEN = /(?<![\p{L}])(?:etc|more|others|or|maybe|like|any|also)(?![\p{L}])/iu;
const NUMBER_VALUE: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
function withNames(ctx: Ctx, q: Quote): Quote {
  const s = sentenceOf(ctx, q);
  const intro = ctx.masked.slice(q.end).match(LIST_INTRO);
  if (!s || !intro) return q;
  const end = q.end + intro[0].length;
  // "3 pages (Home, Menu and Contact)": the list is what the brackets hold, and the quote takes the closing one in.
  const bracket = intro[0].includes("(");
  const close = bracket ? ctx.masked.slice(end, s.end).indexOf(")") : -1;
  if (bracket && close < 0) return q;
  const rest = bracket
    ? ctx.masked.slice(end, end + close)
    : ctx.masked.slice(end, s.end).replace(/[\s.!?…]+$/u, "");
  const parts = rest.split(new RegExp(LIST_SPLIT, "giu")).filter((part) => /\p{L}/u.test(part));
  if (!rest || !isList(rest) || HAS_DIGIT.test(rest) || LIST_OPEN.test(rest)) return q;
  if (parts.some((part) => wordsOf(part).length > 4)) return q;
  const said = ctx.masked.slice(q.start, q.end).match(NUMBER)?.[0].toLowerCase() ?? "";
  const count = NUMBER_VALUE[said] ?? Number(said);
  if (Number.isFinite(count) && count > 0 && count !== parts.length) return q;
  const wider = cut(ctx, q.start, end + rest.length + (bracket ? 1 : 0));
  const intact = ctx.masked.slice(wider.start, wider.end) === ctx.original.slice(wider.start, wider.end);
  const clean = vagueIn(ctx, wider).length === 0 && clauseSignal(ctx.masked, wider) === null;
  return intact && clean ? wider : q;
}

/**
 * A content point must say who does the work: I, we, my, you, a name, or a word like "will", "by" or "send".
 * Judgement call: "the logo" alone does not, so it is Unclear and we ask.
 */
const WHO_WORDS = new Set([
  ...["will", "shall", "by", "from", "client", "owner", "myself", "ourselves", "us", "someone", "somebody", "they", "he", "she"],
  // Hindi and Tamil in English letters: I, we, my, our, you.
  ...["mai", "hum", "mere", "mera", "meri", "hamara", "hamare", "hamari", "humara", "humare", "humari", "aap"],
  ...["naan", "naanga", "nanga", "enga", "ungal", "neenga"],
]);
/** What is done with the text, photos and logo. "Sends" and "sending" count too (see `roots`). */
const DOING = new Set([
  "send", "provide", "supply", "give", "bring", "make", "write", "handle", "do", "does", "doing", "take", "share",
  "upload", "create", "draw", "shoot", "click", "arrange",
]);
/** "bhej dunga", "denge", "bhejega", "anuppuren", "tharom": I will, we will, he will. */
const INDIC_WILL = /(?:unga|ungi|enge|engi|ega|egi|[aeiou]ren|[aeiou]rom)$/;
/** A letter from another alphabet. Our word lists cannot read those words, so the AI's label stands. */
const OTHER_ALPHABET = /(?!\p{Script=Latin})\p{L}/u;
const isDoing = (w: string) => [...roots(w)].some((root) => DOING.has(root));

function namesWho(quote: string): boolean {
  if (OTHER_ALPHABET.test(quote)) return true;
  if (/\p{L}['’]s(?![\p{L}])/u.test(quote)) return true; // "Ravi's photos"
  return wordsOf(quote).some(
    (w) => SELF.has(w) || YOU.has(w) || WHO_WORDS.has(w) || isDoing(w) || INDIC_WILL.test(w) || /^\p{L}+'ll$/u.test(w),
  );
}

/**
 * Does the text hold a word that is not the thing itself, what is done with it, or a small word? In "nephew will
 * make the logo" that is "nephew". "Make the logo" has none, so it does not say whose job it is.
 */
function namesSomeone(text: string): boolean {
  return wordsOf(text).some(
    (w) =>
      !NEUTRAL.has(w) && !isDoing(w) && !["will", "shall", "please", "all"].includes(w) &&
      !ALL_CONTENT.test(w) && !CONTENT_ITEMS.some(([, item]) => item.test(w)),
  );
}

/**
 * A title that leaves out half of a job misleads: "Make the logo" when the quote says the nephew makes it, or "My
 * son" when the quote says he updates the prices. Judgement call: our title then comes from the quote.
 */
function jobIsWhole(title: string, quote: string, decision: DecisionId): boolean {
  if (decision === "content") return namesSomeone(title) || !namesSomeone(quote);
  if (decision === "ordering-upkeep" || decision === "booking-timetable" || decision === "blog-who") {
    return ANSWERS[decision].test(title) || !ANSWERS[decision].test(quote);
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// Step 7: the title check (section 7)
// ---------------------------------------------------------------------------------------------

const QUOTE_TITLED = new Set<DecisionId>(["deadline", "size", "budget"]);
const NEUTRAL = new Set([
  "a", "an", "the", "of", "for", "and", "or", "to", "in", "on", "with", "by", "at", "from", "is", "are", "page",
  "pages", "number", "deadline", "date", "launch", "budget", "look", "feel", "style", "business", "name",
  "audience", "location", "feature",
]);
/** Judgement call: "not" and "wanted" are neutral only for an exclusion, so a title never turns a wish into a no. */
const NEUTRAL_IN_EXCLUSIONS = new Set(["not", "wanted"]);
const WHO = new Set(["client", "will", "supplies", "provides", "sends", "gives"]);
const SELF = new Set(["i", "i'll", "we", "we'll", "my", "our"]);
/** Judgement call: "We need you to write the text" means the freelancer writes it. */
const YOU = new Set(["you", "you'll", "your", "yours", "yourself", "u"]);

/** Ignore a final s, but keep very short words whole ("is", "us", "ads"). */
const stem = (w: string) => (w.length >= 4 && w.endsWith("s") ? w.slice(0, -1) : w);

/**
 * A word and the word with a known ending taken off: s, es, ing, ed, er, ment (and ies for y).
 * After ing, ed and er the root may also have lost an e ("managing") or doubled a letter ("shopping").
 * The root keeps at least 3 letters.
 */
const ENDINGS = ["ment", "ing", "ies", "es", "ed", "er", "s"];
function roots(word: string): Set<string> {
  const found = new Set([word]);
  for (const ending of ENDINGS) {
    if (!word.endsWith(ending) || word.length - ending.length < 3) continue;
    const root = word.slice(0, -ending.length);
    found.add(ending === "ies" ? `${root}y` : root);
    if (ending === "ing" || ending === "ed" || ending === "er") {
      found.add(`${root}e`);
      if (/(\p{L})\1$/u.test(root)) found.add(root.slice(0, -1));
    }
  }
  return found;
}
/** Two words match only when they are the same after taking a known ending off ("orders", "ordering"). */
const sameWord = (a: string, b: string) => {
  const of = roots(a);
  return [...roots(b)].some((r) => of.has(r));
};

/** A web address, domain name or email as the first word keeps the client's letters ("sweetcrumbs.in"). */
const ADDRESS_FIRST = /^(?:https?:\/\/\S+|www\.\S+|[^\s@]+@[^\s@]+\.[\p{L}]{2,}|(?:[\p{L}\p{N}-]+\.)+\p{L}{2,})(?![\p{L}\p{N}])/u;
const capitalise = (text: string) =>
  ADDRESS_FIRST.test(text.trimStart()) ? text : text.charAt(0).toUpperCase() + text.slice(1);

function titlePasses(title: string, quote: string, decision: DecisionId, exclusion: boolean): boolean {
  const words = wordsOf(title);
  if (words.length === 0) return false;
  const said = wordsOf(quote);
  const clientDoesIt =
    (decision === "content" || decision === "hosting") &&
    said.some((w) => SELF.has(w)) &&
    !said.some((w) => YOU.has(w));
  return words.every(
    (w) =>
      NEUTRAL.has(w) ||
      NEUTRAL.has(stem(w)) ||
      (exclusion && NEUTRAL_IN_EXCLUSIONS.has(w)) ||
      (clientDoesIt && WHO.has(w)) ||
      said.some((s) => sameWord(w, s)),
  );
}

function checkedTitle(w: Working): string {
  const { decision, title } = w.ai;
  const quote = w.quote.text;
  if (w.label === "confirmed" && QUOTE_TITLED.has(decision)) return capitalise(quote);
  // A title with a number ("15,000 rupees") next to a quote that holds "around" would look exact.
  if (w.widened && (HAS_DIGIT.test(title) || HAS_NUMBER_WORD.test(title))) return capitalise(quote);
  const whole = w.label !== "confirmed" || w.exclusion || jobIsWhole(title, quote, decision);
  if (whole && titlePasses(title, quote, decision, w.exclusion)) return capitalise(title.trim());
  if (decision === "content" || decision === "hosting") return `The client said "${quote}"`;
  return capitalise(quote);
}

// ---------------------------------------------------------------------------------------------
// Steps 3 to 6, for one point that passed the quote check
// ---------------------------------------------------------------------------------------------

interface Working {
  ai: AiPoint;
  /** The quote found in step 1. An Unclear point always keeps it. */
  full: Quote;
  quote: Quote;
  label: "confirmed" | "unclear";
  exclusion: boolean;
  reason: string;
  /** Went from Confirmed to Unclear. */
  downgraded: boolean;
  /** Our code made the quote longer: it took in a hedge word ("around") or the names after a count. */
  widened?: boolean;
}

function checkOne(ctx: Ctx, ai: AiPoint, full: Quote): Working {
  const w: Working = { ai, full, quote: full, label: ai.label, exclusion: false, reason: "", downgraded: false };
  const decision = ai.decision;

  if (ai.label === "unclear") {
    w.reason = unclearReason(ctx, full, decision);
    return w;
  }

  const unclear = (reason: string): Working =>
    Object.assign(w, { label: "unclear", exclusion: false, quote: full, reason, downgraded: true } as const);

  // 3. Vague words.
  const inside = vagueIn(ctx, full);
  if (inside.length > 0) {
    if (isVagueDecision(decision)) return unclear(unclearReason(ctx, full, decision));
    const piece = longestPiece(ctx, full, inside);
    if (!piece) return unclear(unclearReason(ctx, full, decision));
    w.quote = piece;
  }

  // 4. Clause check. An exclusion needs a negation; anything else needs no signal at all.
  const signal = clauseSignal(ctx.masked, w.quote);
  if (ai.exclusion ? signal !== "negation" : signal !== null) {
    return unclear(signal ? SIGNAL_WHY[signal] : unclearReason(ctx, full, decision));
  }

  // 5. Not having something, or not now, is not a no.
  if (ai.exclusion) {
    if (NEVER_EXCLUDED.has(decision) || saysNotNow(ctx, w.quote)) return unclear(SIGNAL_WHY.negation);
    return Object.assign(w, { exclusion: true, reason: EXCLUDED });
  }

  // 5b. A content point says who does the work.
  if (decision === "content" && !namesWho(w.quote.text)) return unclear(NO_WHO);

  // 6. Evidence check. Then: one end of a range, a start date, or a list the client says goes on.
  if (decision === "deadline" || decision === "size" || decision === "budget") {
    if (!hasEvidence(ctx, w.quote, decision)) return unclear(unclearReason(ctx, full, decision));
    if (oneEndOfRange(ctx, w.quote)) return unclear(SIGNAL_WHY.option);
    if (decision === "deadline" && notTheDeadline(ctx, w.quote)) return unclear(unclearReason(ctx, full, decision));
  }
  if (isVagueDecision(decision) && listGoesOn(ctx, w.quote)) return unclear(unclearReason(ctx, full, decision));
  if (decision === "size") {
    const wider = withNames(ctx, w.quote);
    w.widened = wider !== w.quote;
    w.quote = wider;
  }
  if (decision === "deadline" || decision === "size" || decision === "budget") w.quote = keepLimits(ctx, w.quote);

  w.reason = STATED;
  return w;
}

// ---------------------------------------------------------------------------------------------
// Our own vague words (end of section 8)
// ---------------------------------------------------------------------------------------------

const VAGUE_TITLE: Record<VagueDecision, string> = { look: "Look and feel", deadline: "Deadline", size: "Size", budget: "Budget" };
const VAGUE_CATEGORY: Record<VagueDecision, Category> = { look: "look", deadline: "dates", size: "deliverables", budget: "constraints" };
const RUN_GAP = /^(?:[^\S\r\n]|,|(?<![\p{L}])and(?![\p{L}]))*$/iu;
const vagueKey = (word: string) => word.toLowerCase().replace(/[\s-]+/g, " ");

function ownVaguePoints(ctx: Ctx, points: Point[]): Point[] {
  const unclearQuotes = points.flatMap((p) => (p.label === "unclear" && p.quote ? [p.quote] : []));
  const added = new Set<string>();
  const kept = ctx.vague.filter((v) => {
    if (unclearQuotes.some((q) => v.start >= q.start && v.end <= q.end)) return false;
    const key = vagueKey(v.word);
    if (added.has(key)) return false;
    added.add(key);
    return true;
  });

  const runs: VagueMatch[][] = [];
  for (const v of kept) {
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    const joined =
      last !== undefined &&
      last.decision === v.decision &&
      RUN_GAP.test(ctx.masked.slice(last.end, v.start)) &&
      sentenceOf(ctx, cut(ctx, last.start, v.end)) !== undefined;
    if (joined) run.push(v);
    else runs.push([v]);
  }

  return runs.map((run) => {
    const decision = run[0].decision;
    return {
      id: "",
      label: "unclear",
      category: VAGUE_CATEGORY[decision],
      decision,
      title: VAGUE_TITLE[decision],
      reason: VAGUE_WHY[decision],
      quote: cut(ctx, run[0].start, run[run.length - 1].end),
      exclusion: false,
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Bare agreement (Round 3 improvement 2)
// ---------------------------------------------------------------------------------------------

/**
 * "ok", "yes sure", "theek hai", "sari": agreeing, but to what? A quote made only of these words never confirms
 * anything, because the words alone do not say what was agreed. English, Hinglish and Tanglish.
 */
const AGREEING = new Set([
  "ok", "okay", "okk", "okkk", "k", "kk", "yes", "yess", "yeah", "yea", "yep", "yup", "ya", "yaa", "sure", "fine",
  "done", "alright", "allright", "right", "correct", "cool", "great", "perfect", "good", "nice", "noted", "agreed",
  "sounds", "go", "ahead", "that", "works", "it", "is", "all", "ok.", "haan", "han", "haa", "ha", "hmm", "hm", "ji",
  "theek", "thik", "theekh", "hai", "chalega", "chalo", "bilkul", "sari", "seri", "saringa", "sariya", "okva", "aama",
  "aamam", "ama", "romba", "nalla", "irukku", "da", "bro", "sir", "madam", "pa", "please", "pls", "thanks", "thank",
  "you", "ty", "then", "so", "and",
]);
const WORDS_ONLY = /[\p{L}\p{M}\p{N}]+/gu;

/** True when every word in the quote only agrees ("ok", "yes sure", "theek hai"), or it has no words. */
export function isBareAgreement(quote: string): boolean {
  const words = quote.toLowerCase().match(WORDS_ONLY) ?? [];
  return words.every((w) => AGREEING.has(w));
}

// ---------------------------------------------------------------------------------------------
// All points
// ---------------------------------------------------------------------------------------------

/**
 * A quote we made longer may now cover another point ("15,000 rupees" and "around 15,000 rupees", or "three pages:
 * Home, Menu and Contact" and "Home, Menu and Contact"). That is one statement, so it is listed once.
 */
function withoutRepeats(work: Working[]): Working[] {
  return work.filter((w, i) =>
    work.every((other, k) => {
      if (k === i || !other.widened || other.ai.decision !== w.ai.decision || other.label !== w.label) return true;
      const covered = other.quote.start <= w.quote.start && w.quote.end <= other.quote.end;
      const same = other.quote.start === w.quote.start && other.quote.end === w.quote.end;
      return !covered || (same && w.widened === true && i < k);
    }),
  );
}

/**
 * `ownVague: false` leaves out our own vague-word points (used for the freelancer's side of a chat, where only what
 * the AI proposed is shown).
 */
export function checkPoints(
  original: string,
  proposed: AiPoint[],
  { ownVague = true }: { ownVague?: boolean } = {},
): { points: Point[]; receipt: Receipt } {
  const masked = maskContacts(original);
  const ctx: Ctx = { original, masked, sentences: splitSentences(masked), vague: findVague(masked) };

  const rejected: Rejection[] = [];
  const seenRejected = new Set<string>();
  const seen = new Set<string>();
  let work: Working[] = [];

  const reject = (ai: AiPoint, reason: string) => {
    // Judgement call: the same invented point twice is listed once.
    const key = `${ai.decision}|${fold(ai.quote)}`;
    if (seenRejected.has(key)) return;
    seenRejected.add(key);
    rejected.push({ title: ai.title, quote: ai.quote.trim() ? ai.quote : null, reason });
  };
  const isHidden = (q: Quote) => masked.slice(q.start, q.end) !== original.slice(q.start, q.end);

  for (const ai of proposed) {
    // 1. Quote check. Words that only exist in the masked text (hidden contacts) were never written,
    // so a quote that reaches into them keeps only the client's own words around them.
    const all = findQuotes(masked, ctx.sentences, ai.sentence, ai.quote);
    if (all.length === 0) {
      reject(ai, NOT_IN_MESSAGE);
      continue;
    }
    const found = isHidden(all[0]) ? unhiddenPart(ctx, all[0]) : all[0];
    if (!found) {
      reject(ai, ONLY_HIDDEN);
      continue;
    }
    if (isBareAgreement(found.text)) {
      reject(ai, BARE_OK);
      continue;
    }

    // 2. Same decision and same quote as an earlier point: ignore it, and do not count it.
    const key = `${ai.decision}@${found.start}-${found.end}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const w = checkOne(ctx, ai, cut(ctx, found.start, found.end));
    // Judgement call: the same words twice in the sentence. We cannot tell which one the AI meant, so
    // a Confirmed point stays Confirmed only if every place says the same ("on 20 Jan ... 2 days before 20 Jan").
    if (w.label === "confirmed") {
      for (const other of all.slice(1).filter((q) => !isHidden(q))) {
        const alt = checkOne(ctx, ai, cut(ctx, other.start, other.end));
        if (alt.label === "confirmed" && alt.exclusion === w.exclusion && fold(alt.quote.text) === fold(w.quote.text)) continue;
        const reason = alt.label === "unclear" ? alt.reason : SIGNAL_WHY.option;
        Object.assign(w, { label: "unclear", exclusion: false, quote: w.full, reason, downgraded: true });
        break;
      }
    }
    work.push(w);
  }

  // Two Confirmed deadlines, or two Confirmed budgets, that say different things are both Unclear.
  for (const decision of ["deadline", "budget"] as const) {
    const confirmed = work.filter((w) => w.label === "confirmed" && w.ai.decision === decision);
    if (new Set(confirmed.map((w) => fold(w.quote.text))).size > 1) {
      for (const w of confirmed) {
        Object.assign(w, { label: "unclear", exclusion: false, quote: w.full, reason: SIGNAL_WHY.option, downgraded: true });
      }
    }
  }

  // An Unclear amount, count or date keeps the hedge word that makes it unclear ("around 15,000 rupees").
  for (const w of work) {
    if (w.label === "unclear" && (w.ai.decision === "budget" || w.ai.decision === "size" || w.ai.decision === "deadline")) {
      const wider = withHedge(ctx, w.quote);
      w.widened = wider !== w.quote;
      w.quote = wider;
    }
  }
  work = withoutRepeats(work);

  // 7. Title check, last, so it sees each point's final label and quote.
  const checked = work.map((w) => ({
    w,
    point: {
      id: "",
      label: w.label,
      // The type label comes from the decision, never from the AI, so it does not change between reviews.
      category: DECISIONS[w.ai.decision].category,
      decision: w.ai.decision,
      title: checkedTitle(w),
      reason: w.reason,
      quote: w.quote,
      exclusion: w.exclusion,
    } satisfies Point,
  }));

  const points: Point[] = checked.map((c) => c.point);
  const downgraded: Rejection[] = checked
    .filter((c) => c.w.downgraded)
    .map((c) => ({ title: c.point.title, quote: c.point.quote.text, reason: c.point.reason }));

  return {
    points: ownVague ? [...points, ...ownVaguePoints(ctx, points)] : points,
    receipt: { proposed: work.length + rejected.length, verified: work.length, rejected, downgraded },
  };
}
