/**
 * Check every point the AI proposes (RULES.md sections 3, 6, 7 and 8). Plain code, no AI.
 * Quotes are looked for in the masked text, because that is what the AI saw, and always cut from the
 * original, so original.slice(quote.start, quote.end) === quote.text for every point.
 * Never log anything here: the message is the client's text.
 */
import type { Category, DecisionId, Point, Quote, Receipt, Rejection } from "@/contract";
import type { AiPoint } from "./ai-point";
import { clauseSignal, type ClauseSignal } from "./clauses";
import { findQuote } from "./quote";
import { maskContacts, splitSentences, type Sentence } from "./text";
import { findVague, VAGUE_WHY, type VagueDecision, type VagueMatch } from "./vague";

// ---------------------------------------------------------------------------------------------
// Reasons (section 3)
// ---------------------------------------------------------------------------------------------

const STATED = "Stated in the client's own words.";
const EXCLUDED = "The client says they do not want this.";
const NOT_IN_MESSAGE = "These words are not in the message.";
const OTHER_WHY = "This could be read more than one way.";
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

/**
 * The masked message before `at` and after `to`. "After" stops at the end of the quote's sentence.
 * "Before" stops only at a line break, because a full stop in "approx. 5000" or "under Rs. 5000" also
 * ends a sentence, and that "approx" or "under" must still be seen.
 */
function around(ctx: Ctx, q: Quote, at: number, to: number): { before: string; after: string } {
  const s = sentenceOf(ctx, q);
  const lineStart = Math.max(ctx.masked.lastIndexOf("\n", at - 1), ctx.masked.lastIndexOf("\r", at - 1)) + 1;
  return { before: ctx.masked.slice(lineStart, at), after: ctx.masked.slice(to, s?.end ?? ctx.masked.length) };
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
function trimEdges(text: string, a: number, b: number): [number, number] | null {
  const tokens = [...text.slice(a, b).matchAll(WORD)];
  const keep = (t: RegExpExecArray | RegExpMatchArray) => !EDGE_WORDS.has(t[0].toLowerCase().replace(APOSTROPHES, "'"));
  const first = tokens.findIndex(keep);
  if (first < 0) return null;
  const last = tokens.findLastIndex(keep);
  return [a + tokens[first].index!, a + tokens[last].index! + tokens[last][0].length];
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
  "yet", "now", "currently", "later", "abhi", "filhal", "ippo", "ippa",
]);

/**
 * Judgement call: "its clause" is read as the quote's whole sentence. A "no" often reaches a clause from
 * an earlier one ("We don't have login, payments"), so a smaller window could miss the "have".
 */
function saysNotNow(ctx: Ctx, q: Quote): boolean {
  const s = sentenceOf(ctx, q);
  return wordsOf(s ? s.text : ctx.masked.slice(q.start, q.end)).some((w) => NOT_NOW.has(w));
}

// ---------------------------------------------------------------------------------------------
// Step 6: the evidence check (section 6)
// ---------------------------------------------------------------------------------------------

const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
const NUMBER = new RegExp(`\\p{Nd}+(?:[.,:/\\-]\\p{Nd}+)*|(?<![\\p{L}\\p{N}])(?:${NUMBER_WORDS})(?![\\p{L}\\p{N}])`, "giu");
const HAS_NUMBER_WORD = new RegExp(`(?<![\\p{L}\\p{N}])(?:${NUMBER_WORDS})(?![\\p{L}\\p{N}])`, "iu");
const HAS_DIGIT = /\p{Nd}/u;

const APPROX = new Set(["about", "around", "approximately", "approx", "roughly", "nearly"]);
const MONTHS = [
  "jan", "january", "feb", "february", "mar", "march", "apr", "april", "may", "jun", "june", "jul", "july",
  "aug", "august", "sep", "sept", "september", "oct", "october", "nov", "november", "dec", "december",
];
/** Words that may sit between an approximate word and its number: "around Rs. 15000", "about Jan 20". */
const SKIP_BEFORE_NUMBER = new Set(["rs", "inr", "usd", "rupees", "rupee", "the", ...MONTHS]);
const CURRENCY_SIGN = /[₹$€£]$/u;

function approximateBefore(text: string): boolean {
  let rest = text;
  for (let i = 0; i < 5; i++) {
    rest = rest.replace(/\s+$/u, "");
    if (rest.endsWith("~")) return true;
    if (CURRENCY_SIGN.test(rest)) {
      rest = rest.slice(0, -1);
      continue;
    }
    const m = rest.match(/(?<![\p{L}\p{N}])(\p{L}+)\.?$/u);
    if (!m) return false;
    const word = m[1].toLowerCase();
    if (APPROX.has(word)) return true;
    if (!SKIP_BEFORE_NUMBER.has(word)) return false;
    rest = rest.slice(0, rest.length - m[0].length);
  }
  return false;
}

/** Judgement call: "5000 approx" or "5000ish" leaves the amount just as open as "approx 5000". */
const APPROX_AFTER = /^(?:\s*(?:approx(?:imately)?|roughly)|-?ish)(?![\p{L}\p{N}])/iu;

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

/**
 * Exactly one day with a month. Judgement call: a range or two dates ("20-25 Jan", "20 Jan – 25 Jan")
 * is a choice, not a date.
 */
function hasDayAndMonth(text: string): boolean {
  if (DAY_RANGE.test(text)) return false;
  const found: [number, number][] = [];
  const note = (start: number, end: number) => {
    if (!found.some(([a, b]) => start < b && a < end)) found.push([start, end]);
  };
  for (const re of [DAY_MONTH, MONTH_DAY]) {
    for (const m of text.matchAll(new RegExp(re.source, "giu"))) note(m.index, m.index + m[0].length);
  }
  for (const m of text.matchAll(NUMERIC_DATE)) {
    if (numericDateIsClear(m[1], m[3], m[4])) note(m.index, m.index + m[0].length);
  }
  return found.length === 1;
}

/** Judgement call: "5-6 pages" is a choice, like "5 or 6 pages". */
const NUMBER_RANGE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:\\p{Nd}+|${NUMBER_WORDS})\\s*(?:[-–—]|to)\\s*(?:\\p{Nd}+|${NUMBER_WORDS})(?![\\p{L}\\p{N}])`,
  "iu",
);

/**
 * A list of two or more names: "home, about and contact". Judgement call: words that describe a size
 * ("a small and neat site") are not names, so they never make a list.
 */
const LIST_SPLIT = /[,;&/+]|(?<![\p{L}])and(?![\p{L}])/iu;
const NOT_NAMES = new Set([
  "small", "smaller", "big", "bigger", "large", "medium", "short", "long", "little", "tiny", "huge", "basic",
  "mini", "enough", "many", "more", "some", "couple", "lot", "lots",
]);
function isList(text: string): boolean {
  if (wordsOf(text).some((w) => NOT_NAMES.has(w))) return false;
  return text.split(new RegExp(LIST_SPLIT, "giu")).filter((part) => /\p{L}/u.test(part)).length >= 2;
}

function hasEvidence(ctx: Ctx, q: Quote, decision: "deadline" | "size" | "budget"): boolean {
  if (approximate(ctx, q)) return false;
  const text = ctx.masked.slice(q.start, q.end);
  if (decision === "deadline") return hasDayAndMonth(text);
  if (decision === "budget") return HAS_DIGIT.test(text);
  if (NUMBER_RANGE.test(text)) return false;
  return HAS_DIGIT.test(text) || HAS_NUMBER_WORD.test(text) || isList(text);
}

const CURRENCY = "(?:₹|\\$|rs\\.?|inr)";
const STARTS_WITH_NUMBER = new RegExp(`^(?:${CURRENCY}\\s*)?(?:\\p{Nd}|(?:${NUMBER_WORDS})(?![\\p{L}]))`, "iu");
const LIMIT_BEFORE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:not more than|less than|more than|at least|up ?to|under|below|within|maximum|max|minimum|over|from)\\s*(?:${CURRENCY}\\s*)?$`,
  "iu",
);
const LIMIT_AFTER = /^(?:\s*(?:maximum|max|at most|minimum|at least|or less|or more|or below|or above)(?![\p{L}\p{N}])|\+)/iu;

/** "5000" must never be stated when the client wrote "under 5000" or "5000 max". */
function keepLimits(ctx: Ctx, q: Quote): Quote {
  const { before, after } = around(ctx, q, q.start, q.end);
  let start = q.start;
  let end = q.end;
  if (STARTS_WITH_NUMBER.test(ctx.masked.slice(q.start, q.end))) {
    const m = before.match(LIMIT_BEFORE);
    if (m) start = q.start - before.length + m.index!;
  }
  const tail = after.match(LIMIT_AFTER);
  if (tail) end += tail[0].length;
  return start === q.start && end === q.end ? q : cut(ctx, start, end);
}

// ---------------------------------------------------------------------------------------------
// Step 7: the title check (section 7)
// ---------------------------------------------------------------------------------------------

const QUOTE_TITLED = new Set<DecisionId>(["deadline", "size", "budget"]);
const NEUTRAL = new Set([
  "a", "an", "the", "of", "for", "and", "or", "to", "in", "on", "with", "by", "at", "from", "is", "are", "page",
  "pages", "number", "deadline", "date", "launch", "budget", "look", "feel", "style", "business", "name",
  "audience", "location", "language", "feature",
]);
/** Judgement call: "not" and "wanted" are neutral only for an exclusion, so a title never turns a wish into a no. */
const NEUTRAL_IN_EXCLUSIONS = new Set(["not", "wanted"]);
const WHO = new Set(["client", "will", "supplies", "provides", "sends", "gives"]);
const SELF = new Set(["i", "i'll", "we", "we'll", "my", "our"]);
/** Judgement call: "We need you to write the text" means the freelancer writes it. */
const YOU = new Set(["you", "you'll", "your", "yours", "yourself", "u"]);

/** Ignore a final s, but keep very short words whole ("is", "us", "ads"). */
const stem = (w: string) => (w.length >= 4 && w.endsWith("s") ? w.slice(0, -1) : w);
const sameWord = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4));

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function titlePasses(title: string, quote: string, decision: DecisionId, exclusion: boolean): boolean {
  const words = wordsOf(title);
  if (words.length === 0) return false;
  const said = wordsOf(quote);
  const stems = said.map(stem);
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
      stems.some((s) => sameWord(stem(w), s)),
  );
}

function checkedTitle(w: Working): string {
  const { decision, title } = w.ai;
  const quote = w.quote.text;
  if (w.label === "confirmed" && QUOTE_TITLED.has(decision)) return capitalise(quote);
  if (titlePasses(title, quote, decision, w.exclusion)) return title.trim();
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

  // 6. Evidence check.
  if (decision === "deadline" || decision === "size" || decision === "budget") {
    if (!hasEvidence(ctx, w.quote, decision)) return unclear(unclearReason(ctx, full, decision));
    w.quote = keepLimits(ctx, w.quote);
  }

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
// All points
// ---------------------------------------------------------------------------------------------

export function checkPoints(original: string, proposed: AiPoint[]): { points: Point[]; receipt: Receipt } {
  const masked = maskContacts(original);
  const ctx: Ctx = { original, masked, sentences: splitSentences(masked), vague: findVague(masked) };

  const rejected: Rejection[] = [];
  const seenRejected = new Set<string>();
  const seen = new Set<string>();
  const work: Working[] = [];

  for (const ai of proposed) {
    // 1. Quote check. Words that only exist in the masked text (hidden contacts) were never written.
    const found = findQuote(masked, ctx.sentences, ai.sentence, ai.quote);
    if (!found || masked.slice(found.start, found.end) !== original.slice(found.start, found.end)) {
      // Judgement call: the same invented point twice is listed once.
      const key = `${ai.decision}|${fold(ai.quote)}`;
      if (!seenRejected.has(key)) {
        seenRejected.add(key);
        rejected.push({ title: ai.title, quote: ai.quote.trim() ? ai.quote : null, reason: NOT_IN_MESSAGE });
      }
      continue;
    }

    // 2. Same decision and same quote as an earlier point: ignore it, and do not count it.
    const key = `${ai.decision}@${found.start}-${found.end}`;
    if (seen.has(key)) continue;
    seen.add(key);

    work.push(checkOne(ctx, ai, cut(ctx, found.start, found.end)));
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

  // 7. Title check, last, so it sees each point's final label and quote.
  const checked = work.map((w) => ({
    w,
    point: {
      id: "",
      label: w.label,
      category: w.ai.category,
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
    points: [...points, ...ownVaguePoints(ctx, points)],
    receipt: { proposed: work.length + rejected.length, verified: work.length, rejected, downgraded },
  };
}
