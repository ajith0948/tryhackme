/** Vague words. Runs in the browser too: no Zod, no AI and no Node imports here. */
import type { VagueHit } from "@/contract";

export type VagueDecision = "look" | "deadline" | "size" | "budget";

export interface VagueMatch extends VagueHit {
  decision: VagueDecision;
}

/** Why a vague answer to each of these decisions is Unclear. */
export const VAGUE_WHY: Record<VagueDecision, string> = {
  look: "People can picture this differently.",
  deadline: "No exact date given.",
  size: "No exact number or list given.",
  budget: "No exact amount given.",
};

const WORDS: Record<VagueDecision, string[]> = {
  look: [
    "modern", "simple", "clean", "professional", "attractive", "stylish", "sleek", "elegant",
    "premium", "beautiful", "minimal", "fancy", "trendy", "creative", "eye-catching",
    "user-friendly", "user friendly", "easy to use",
  ],
  deadline: [
    "quickly", "quick", "asap", "as soon as possible", "soon", "urgent", "urgently",
    "immediately", "fast", "jaldi", "seekiram",
  ],
  size: ["few", "several", "etc", "and so on"],
  budget: ["cheap", "affordable", "reasonable", "flexible", "low cost", "low budget"],
};

/** Phrases in which a vague word means something else. */
const NOT_VAGUE = ["fast food", "coming soon", "dry clean"];

const DECISION_OF = new Map(
  Object.entries(WORDS).flatMap(([decision, words]) =>
    words.map((word) => [key(word), decision as VagueDecision] as const),
  ),
);

/** Lower case, with any run of spaces or dashes as one space. The long s ("ſ") matches "s" when ignoring capitals. */
function key(word: string): string {
  return word.toLowerCase().replace(/ſ/g, "s").replace(/[\s-]+/g, " ");
}

/** Whole words, any capitals. A space in a phrase also matches a dash. */
function wholeWords(phrases: string[]): RegExp {
  const longestFirst = [...phrases].sort((a, b) => b.length - a.length);
  const any = longestFirst.map((p) => p.replace(/[ -]/g, "[\\s-]+")).join("|");
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${any})(?![\\p{L}\\p{M}\\p{N}])`, "giu");
}

const VAGUE = wholeWords(Object.values(WORDS).flat());
const EXCEPTION = wholeWords(NOT_VAGUE);

export function findVague(text: string): VagueMatch[] {
  const skipped = [...text.matchAll(EXCEPTION)].map((m) => [m.index, m.index + m[0].length]);
  return [...text.matchAll(VAGUE)].flatMap((m) => {
    const start = m.index;
    const end = start + m[0].length;
    if (skipped.some(([from, to]) => start >= from && end <= to)) return [];
    const decision = DECISION_OF.get(key(m[0]));
    if (decision === undefined) return []; // any other odd case-folding match
    return [{ word: m[0], start, end, why: VAGUE_WHY[decision], decision }];
  });
}
