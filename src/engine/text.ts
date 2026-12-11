/** Text tools. Runs in the browser too: no Zod, no AI and no Node imports here. */

export interface Sentence {
  /** Starts at 1. */
  n: number;
  text: string;
  start: number;
  end: number;
}

const SENTENCE_END = /[.!?](?=\s|$)|[\r\n\u2028\u2029]/g;
const HAS_CONTENT = /[\p{L}\p{N}]/u;

export function splitSentences(text: string): Sentence[] {
  const cuts = [...text.matchAll(SENTENCE_END)].map((m) => m.index + 1);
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

const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

// A single space or dash may sit between any two digits.
const PHONE =
  /\+(?:[ -]?\d){10,14}(?!\d)|(?<!\d)(?:(?:0|91)[ -]?)?[6-9](?:[ -]?\d){9}(?!\d)/g;

const CURRENCY_BEFORE = /(?:₹|\brs\.?|\binr|\brupees)\s*$/i;
const CURRENCY_AFTER = /^\s*(?:₹|(?:rs|inr|rupees)\b)/i;

/** "60000-80000" is a price range, not a phone number. */
function isPriceRange(match: string, text: string, start: number): boolean {
  const parts = match.split("-");
  if (match.startsWith("+") || parts.length !== 2) return false;
  if (parts.every((part) => part.trim().endsWith("00"))) return true;
  return (
    CURRENCY_BEFORE.test(text.slice(0, start)) ||
    CURRENCY_AFTER.test(text.slice(start + match.length))
  );
}

/** Same length in, same length out, so every position still matches the original. */
const hide = (value: string) => value.replace(/[\p{L}\p{N}]/gu, (c) => "x".repeat(c.length));

export function maskContacts(text: string): string {
  return text
    .replace(EMAIL, hide)
    .replace(PHONE, (match, start: number, whole: string) =>
      isPriceRange(match, whole, start) ? match : hide(match),
    );
}
