/** Text tools. Runs in the browser too: no Zod, no AI and no Node imports here. */

export interface Sentence {
  /** Starts at 1. */
  n: number;
  text: string;
  start: number;
  end: number;
  /** Set only in a pasted chat, for the freelancer's own sentences. */
  by?: "freelancer";
}

const SENTENCE_END = /[.!?](?=\s|$)|\r\n|[\r\n\u2028\u2029]/g;
const HAS_CONTENT = /[\p{L}\p{N}]/u;

/** "Rs. 5000", "approx. 5000", "e.g. booking": the full stop does not end the sentence. */
const ALWAYS_ABBREVIATION = /(?<![\p{L}\p{N}])(?:e\.g|i\.e|approx|appx|aprox|mr|mrs|ms|dr|vs)$/iu;
/** Not the end when a digit, a lower-case letter or a currency sign follows ("Jan. 20", "Rs. 5000"). */
const ABBREVIATION_BEFORE_NUMBER =
  /(?<![\p{L}\p{N}])(?:rs|inr|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)$/iu;
/** "etc." ends the sentence only when a capital or nothing follows. */
const ETC = /(?<![\p{L}\p{N}])etc$/iu;

/**
 * A line that ends in one of these carries on onto the next line ("We do not\nneed payment").
 * Judgement call: never after : - ( , or when it is the only word on its line ("Login - no").
 */
const DANGLING = new Set([
  "not", "no", "never", "cannot", "dont", "doesnt", "wont", "cant", "maybe", "perhaps", "possibly", "probably",
  "also", "want", "a", "an", "the", "and", "or", "to", "will", "would", "do", "if", "may", "might", "could",
  "should", "can", "we", "i", "our", "my", "your", "of", "for", "with", "but", "is", "are", "be",
]);
const LAST_WORD = /([\p{L}\p{M}\p{N}'’ʼ]+)[^\S\r\n\u2028\u2029]*$/u;
const LINE_START = /[\r\n\u2028\u2029]/;

function isAbbreviation(before: string, after: string): boolean {
  if (ALWAYS_ABBREVIATION.test(before)) return true;
  const next = after.match(/^\s*(\S)/u)?.[1] ?? "";
  if (ABBREVIATION_BEFORE_NUMBER.test(before)) return /[\p{Nd}\p{Ll}₹$]/u.test(next);
  if (ETC.test(before)) return /\p{Ll}/u.test(next);
  return false;
}

/** The line before a line break ends in a dangling word, and the next line is not blank. */
function carriesOn(text: string, at: number, breakLength: number): boolean {
  const lineFrom = Math.max(...[..."\r\n\u2028\u2029"].map((c) => text.lastIndexOf(c, at - 1))) + 1;
  const line = text.slice(lineFrom, at);
  const m = line.match(LAST_WORD);
  if (!m) return false;
  const word = m[1].toLowerCase();
  if (!DANGLING.has(word.replace(/['’ʼ]/g, "")) && !/n['’ʼ]t$/.test(word)) return false;
  const rest = line.slice(0, m.index).trimEnd();
  if (!HAS_CONTENT.test(rest) || /[:,;(\-–—]$/.test(rest)) return false;
  const next = text.slice(at + breakLength).match(/^[^\S\r\n\u2028\u2029]*([\s\S])/u)?.[1];
  return next !== undefined && !LINE_START.test(next);
}

export function splitSentences(text: string): Sentence[] {
  const cuts: number[] = [];
  for (const m of text.matchAll(SENTENCE_END)) {
    const at = m.index;
    if (m[0] === "." && isAbbreviation(text.slice(Math.max(0, at - 10), at), text.slice(at + 1, at + 20))) continue;
    if (/^[\r\n\u2028\u2029]/.test(m[0]) && carriesOn(text, at, m[0].length)) continue;
    cuts.push(at + m[0].length);
  }
  const sentences: Sentence[] = [];
  let from = 0;
  for (const to of [...cuts, text.length]) {
    const piece = text.slice(from, to);
    const body = piece.trim();
    if (HAS_CONTENT.test(body)) {
      const start = from + piece.indexOf(body);
      sentences.push({ n: sentences.length + 1, text: body, start, end: start + body.length });
    }
    from = to;
  }
  return sentences;
}

const EMAIL =
  /(?<![\p{L}\p{M}\p{N}._%+'’-])[\p{L}\p{M}\p{N}._%+'’-]+@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+/gu;

// Up to two of these may sit between any two digits: a space (not a line break), a dash, a dot or a bracket.
const SEP = "(?:[^\\S\\r\\n\\u2028\\u2029]|[-.()\\u2010-\\u2015\\u2212]){0,2}";
const PHONE = new RegExp(
  [
    `\\+${SEP}\\(?9${SEP}1(?:${SEP}\\d){10}(?!\\d)`, // +91 and exactly 10 digits
    `\\+(?:${SEP}\\d){10,14}(?!\\d)`,
    `(?<!\\d)(?:(?:0|91)${SEP})?[6-9](?:${SEP}\\d){9}(?!\\d)`,
  ].join("|"),
  "g",
);

const CURRENCY_BEFORE = /(?:₹|\brs\.?|\binr|\brupees)\s*$/i;
const CURRENCY_AFTER = /^\s*(?:₹|(?:rs|inr|rupees)\b)/i;

/** "60000-80000" or "75000 90000 rupees" is a price range, not a phone number. */
function isPriceRange(match: string, text: string, start: number): boolean {
  if (match.startsWith("+")) return false;
  const parts = match.split(/\D+/).filter(Boolean);
  if (parts.length !== 2) return false;
  if (parts.every((part) => part.endsWith("00"))) return true;
  return (
    CURRENCY_BEFORE.test(text.slice(0, start)) ||
    CURRENCY_AFTER.test(text.slice(start + match.length))
  );
}

/** Same length in, same length out, so every position still matches the original. */
const hide = (value: string) => value.replace(/[\p{L}\p{M}\p{N}]/gu, (c) => "x".repeat(c.length));

export function maskContacts(text: string): string {
  return text
    .replace(EMAIL, hide)
    .replace(PHONE, (match, start: number, whole: string) =>
      isPriceRange(match, whole, start) ? match : hide(match),
    );
}
