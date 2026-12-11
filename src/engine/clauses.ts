/** Clause check (RULES.md section 5): does a hedge, a "no" or a choice sit next to the quote? */

import type { Quote } from "@/contract";
import { splitSentences } from "./text";

export type ClauseSignal = "hedge" | "negation" | "option";

/** What starts a clause. "word" means but, though, ... or a splitting "and". */
type Break = "sentence" | "comma" | "semicolon" | "colon" | "bracket" | "dash" | "word";

interface Word {
  /** Lower case, with curly apostrophes made straight. */
  w: string;
  start: number;
  end: number;
  clause: number;
}

interface Clause {
  sentence: number;
  breaks: Set<Break>;
  /** Index of its first and last word in the list of all words. */
  first: number;
  last: number;
}

const APOSTROPHES = /[‘’ʼ]/g;

// A word may hold an apostrophe between letters ("don't"), or , . : between digits ("15,000", "7:30").
// A separator is , ; : ( ) or a dash with spaces around it. Group 1 is a word, group 2 a separator.
const TOKEN =
  /([\p{L}\p{M}\p{N}]+(?:(?:['‘’ʼ]|(?<=\p{N})[.,:](?=\p{N}))[\p{L}\p{M}\p{N}]+)*)|([,;:()]|(?<=^|\s)[-–—]+(?=\s|$))/gu;

const SEPARATOR: Record<string, Break> = { ",": "comma", ";": "semicolon", ":": "colon", "(": "bracket", ")": "bracket" };

const SPLIT_BEFORE = new Set(["but", "though", "although", "except", "unless", "however"]);
const AND_SPLITS_BEFORE = new Set([
  "i", "we", "you", "it", "they", "no", "not", "don't", "do", "will", "please", "need", "want",
  "maybe", "possibly", "perhaps",
]);

const HEDGES: string[][] = [
  "maybe", "perhaps", "possibly", "might", "probably", "ideally", "hopefully", "eventually", "optional",
  "not sure", "thinking of", "thinking about", "considering", "nice to have", "would be nice", "if",
  "shayad", "agar", "may need", "may want", "may add", "may be", "may also", "could add", "could also",
].map((h) => h.split(" "));
const IF_IS_NOT_A_HEDGE_AFTER = new Set(["know", "see", "check", "ask", "me", "wondering"]);
/** A clause made only of these, around a hedge, is a hedge about its neighbour ("but maybe later"). */
const BARE_HEDGE_WORDS = new Set([
  "if", "possible", "maybe", "perhaps", "possibly", "later", "not", "sure", "yet", "but", "only",
  "optional", "though", "may", "be", "you", "can", "we",
]);

const NEGATIONS = new Set([
  "no", "not", "never", "without", "cannot",
  "dont", "doesnt", "didnt", "wont", "cant", "isnt", "arent", "wouldnt", "shouldnt",
]);
const INDIC_NEGATIONS = new Set(["nahi", "nahin", "vendam", "venam", "illa", "illai"]);
const NEED_WORDS = new Set(["need", "needed", "want", "wanted", "require", "required", "necessary"]);

const OPTIONS = new Set(["or", "either"]);
const OR_IS_NOT_AN_OPTION_BEFORE = new Set(["less", "more", "under", "over", "below", "above"]);

/** A trailing hedge may follow any of these, but never a word such as "and". */
const TRAILING_BREAKS: Break[] = ["comma", "semicolon", "colon", "bracket", "dash"];
const TRAILING_MAX_WORDS = 4;
const OPTION_REACH = 4;

const CARRY_STOPS_AT_START = new Set(["but", "though", "although", "except", "however", "just", "only"]);
const CARRY_STOPS_ANYWHERE = new Set([
  "need", "want", "have", "is", "are", "will", "should", "must", "can", "send", "make", "build", "give",
  "please", "chahiye", "venum", "nahi", "nahin", "vendam", "venam",
]);

/** Splits every sentence of the message into clauses. Clauses never cross a sentence's end. */
function split(text: string): { words: Word[]; clauses: Clause[] } {
  const words: Word[] = [];
  const clauses: Clause[] = [];

  for (const sentence of splitSentences(text)) {
    const tokens = [...sentence.text.matchAll(TOKEN)];
    let breaks = new Set<Break>(["sentence"]);
    let first = words.length;

    const close = (why: Break) => {
      if (words.length > first) {
        clauses.push({ sentence: sentence.n, breaks, first, last: words.length - 1 });
        breaks = new Set();
        first = words.length;
      }
      breaks.add(why);
    };

    tokens.forEach((token, i) => {
      const [, word, sep] = token;
      if (sep !== undefined) {
        close(SEPARATOR[sep] ?? "dash");
        return;
      }
      const w = word.toLowerCase().replace(APOSTROPHES, "'");
      const next = tokens[i + 1]?.[1]?.toLowerCase().replace(APOSTROPHES, "'");
      if (SPLIT_BEFORE.has(w) || (w === "and" && next !== undefined && AND_SPLITS_BEFORE.has(next))) {
        close("word");
      }
      const start = sentence.start + token.index;
      words.push({ w, start, end: start + word.length, clause: clauses.length });
    });
    close("sentence");
  }
  return { words, clauses };
}

export function clauseSignal(text: string, quote: Quote): ClauseSignal | null {
  const { words, clauses } = split(text);

  const inside = words.flatMap((word, i) => (word.end > quote.start && word.start < quote.end ? [i] : []));
  if (inside.length === 0) return null;
  const qa = inside[0];
  const qb = inside[inside.length - 1];
  const c1 = words[qa].clause;
  const c2 = words[qb].clause;

  const w = (i: number) => words[i]?.w;
  /** The word at i, but only if it is in clause c. */
  const inClause = (i: number, c: number) => (words[i]?.clause === c ? words[i].w : undefined);

  /** Hedges in clause c, as [first word, last word]. */
  const hedgesIn = (c: number): [number, number][] => {
    const found: [number, number][] = [];
    for (let i = clauses[c].first; i <= clauses[c].last; i++) {
      for (const phrase of HEDGES) {
        if (!phrase.every((part, k) => inClause(i + k, c) === part)) continue;
        if (phrase[0] === "if" && IF_IS_NOT_A_HEDGE_AFTER.has(inClause(i - 1, c) ?? "")) continue;
        found.push([i, i + phrase.length - 1]);
      }
    }
    return found;
  };

  const isNegation = (i: number): boolean => {
    const c = words[i].clause;
    const word = w(i);
    if (!NEGATIONS.has(word) && !word.endsWith("n't")) return false;
    if (word === "no" || word === "not") {
      const a = inClause(i + 1, c);
      const b = inClause(i + 2, c);
      if (a === "over" || ((a === "more" || a === "less") && b === "than")) return false;
    }
    return true;
  };

  const isOption = (i: number): boolean =>
    OPTIONS.has(w(i)) && !(w(i) === "or" && OR_IS_NOT_AN_OPTION_BEFORE.has(inClause(i + 1, words[i].clause) ?? ""));

  const range = (c: number) => Array.from({ length: clauses[c].last - clauses[c].first + 1 }, (_, k) => clauses[c].first + k);

  // Lists carry on: after a comma, a clause takes the hedge or negation of the clause before it.
  const carried: { hedge: boolean; negation: boolean }[] = [];
  const state: { hedge: boolean; negation: boolean }[] = [];
  clauses.forEach((clause, c) => {
    const ids = range(c);
    const before = clauses[c - 1];
    const carries =
      before !== undefined &&
      before.sentence === clause.sentence &&
      clause.breaks.has("comma") &&
      !CARRY_STOPS_AT_START.has(w(clause.first)) &&
      !ids.some((i) => CARRY_STOPS_ANYWHERE.has(w(i)));
    carried[c] = carries ? state[c - 1] : { hedge: false, negation: false };
    state[c] = {
      hedge: hedgesIn(c).length > 0 || carried[c].hedge,
      negation: ids.some((i) => isNegation(i) || INDIC_NEGATIONS.has(w(i))) || carried[c].negation,
    };
  });

  const quoteClauses = Array.from({ length: c2 - c1 + 1 }, (_, k) => c1 + k);

  /** "if" and "maybe later" count wherever they come after the quote. */
  const reachesBack = (a: number) => w(a) === "if" || (w(a) === "maybe" && inClause(a + 1, words[a].clause) === "later");

  // Hedge: inside, before it in its first clause, after it in its last clause (straight after, as the
  // last word, "if" or "maybe later"), a neighbouring hedge clause, or carried on from a list.
  const hedge =
    quoteClauses.some((c) =>
      hedgesIn(c).some(
        ([a, b]) =>
          (a <= qb && b >= qa) ||
          (c === c1 && b < qa) ||
          (c === c2 && a === qb + 1) ||
          (c === c2 && a > qb && (b === clauses[c].last || reachesBack(a))),
      ),
    ) ||
    trailingHedge(c2) ||
    leadingHedge(c1) ||
    quoteClauses.some((c) => carried[c].hedge);

  function isBareHedge(c: number): boolean {
    return hedgesIn(c).length > 0 && range(c).every((i) => BARE_HEDGE_WORDS.has(w(i)));
  }

  /** "online ordering, if possible" or "a shop but maybe later". */
  function trailingHedge(c: number): boolean {
    const next = clauses[c + 1];
    if (next === undefined || next.sentence !== clauses[c].sentence) return false;
    if (next.last - next.first + 1 > TRAILING_MAX_WORDS || hedgesIn(c + 1).length === 0) return false;
    const afterMark = TRAILING_BREAKS.some((b) => next.breaks.has(b)) && w(next.first) !== "and";
    return afterMark || isBareHedge(c + 1);
  }

  /** "If possible, we need online ordering". */
  function leadingHedge(c: number): boolean {
    const before = clauses[c - 1];
    return (
      before !== undefined &&
      before.sentence === clauses[c].sentence &&
      w(before.first) === "if" &&
      isBareHedge(c - 1)
    );
  }

  // Negation: inside, before it in its first clause, or after it in its last clause as "not" (or
  // another negation word) followed later by a need word. Hindi or Tamil: anywhere in its clauses.
  const negationAfter = (i: number) =>
    words[i].clause === c2 &&
    i > qb &&
    w(i) !== "without" &&
    isNegation(i) &&
    range(c2).some((j) => j > i && NEED_WORDS.has(w(j)));
  const negation =
    quoteClauses.some((c) =>
      range(c).some(
        (i) =>
          (isNegation(i) && ((i >= qa && i <= qb) || (c === c1 && i < qa))) ||
          negationAfter(i) ||
          INDIC_NEGATIONS.has(w(i)),
      ),
    ) || quoteClauses.some((c) => carried[c].negation);

  // Option: inside, or within 4 words before or after it in the same clause.
  const option = quoteClauses.some((c) =>
    range(c).some(
      (i) =>
        isOption(i) &&
        ((i >= qa && i <= qb) || (c === c1 && i < qa && i >= qa - OPTION_REACH) || (c === c2 && i > qb && i <= qb + OPTION_REACH)),
    ),
  );

  if (hedge) return "hedge";
  if (negation) return "negation";
  if (option) return "option";
  return null;
}
