/** Quote check (RULES.md section 4): find the AI's quote in the client's own message. */

import type { Quote } from "@/contract";
import type { Sentence } from "./text";

const SINGLE_MARKS = new Set(["‘", "’", "‚", "‛", "ʼ", "′"]);
const DOUBLE_MARKS = new Set(["“", "”", "„", "‟", "″"]);
const SPACE = /\s/;
const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;

/**
 * Words, so a match never starts or ends inside one. An apostrophe between letters is part of the
 * word ("don't"), and so is , . : between digits ("15,000") and / or - next to a digit ("20/12",
 * "15k-20k"), so half of a number, range or date is never quoted on its own.
 */
const WORD = /[\p{L}\p{M}\p{N}]+(?:(?:'|(?<=\p{N})[.,:](?=\p{N})|(?<=\p{N})[/-]|[/-](?=\p{N}))[\p{L}\p{M}\p{N}]+)*/gu;

/** One code unit in, one code unit out, so positions can be mapped back. */
function foldChar(c: string): string {
  if (SINGLE_MARKS.has(c)) return "'";
  if (DOUBLE_MARKS.has(c)) return '"';
  const lower = c.toLowerCase();
  return lower.length === 1 ? lower : c;
}

interface Folded {
  text: string;
  /** For each character of `text`, its position in the original. */
  at: number[];
}

/** Ignore capitals and curly versus straight marks, and turn every run of spaces into one space. */
function fold(text: string): Folded {
  let out = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (SPACE.test(c)) {
      if (out.endsWith(" ")) continue;
      out += " ";
    } else {
      out += foldChar(c);
    }
    at.push(i);
  }
  return { text: out, at };
}

/** Where each folded match of `claim` sits in the sentence, as original positions. */
function matchesIn(sentence: Sentence, claim: string): Quote[] {
  const folded = fold(sentence.text);
  const cuts = new Set<number>();
  for (const m of folded.text.matchAll(WORD)) {
    for (let i = m.index + 1; i < m.index + m[0].length; i++) cuts.add(i);
  }
  const found: Quote[] = [];
  for (let i = folded.text.indexOf(claim); i >= 0; i = folded.text.indexOf(claim, i + 1)) {
    const endAt = i + claim.length;
    if (cuts.has(i) || cuts.has(endAt)) continue; // would cut a word in two
    const start = sentence.start + folded.at[i];
    const end = sentence.start + folded.at[endAt - 1] + 1;
    found.push({ text: "", start, end });
  }
  return found;
}

/** A letter or a digit. A mark alone (such as the emoji variation selector) is not enough. */
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
/** Half of a character that needs two code units, such as an emoji cut in two. */
const LONE_SURROGATE = /\p{Surrogate}/u;

/**
 * Every place `claimed` appears in sentence `n`, or failing that, its one and only place in the whole
 * message. Each quote is cut from `text`, never taken from the AI. Empty to reject.
 */
export function findQuotes(text: string, sentences: Sentence[], n: number, claimed: string): Quote[] {
  if (LONE_SURROGATE.test(claimed)) return [];
  const claim = fold(claimed).text.trim();
  if (!WORD_CHAR.test(claim) || !LETTER_OR_DIGIT.test(claim)) return [];

  const cut = (q: Quote): Quote => ({ text: text.slice(q.start, q.end), start: q.start, end: q.end });

  const named = sentences.find((s) => s.n === n);
  const inNamed = named ? matchesIn(named, claim) : [];
  if (inNamed.length > 0) return inNamed.map(cut);

  const everywhere = sentences.flatMap((s) => matchesIn(s, claim));
  return everywhere.length === 1 ? [cut(everywhere[0])] : [];
}

/** The first place `claimed` appears in sentence `n`, or its only place in the message. Null to reject. */
export function findQuote(text: string, sentences: Sentence[], n: number, claimed: string): Quote | null {
  return findQuotes(text, sentences, n, claimed)[0] ?? null;
}
