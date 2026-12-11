/** The quick check (RULES.md section 14): our rules only, for when the AI is unavailable. */
import type { DecisionId, Point } from "@/contract";
import { checkPoints } from "./check";
import { DECISIONS, WEBSITE_SIZE_TITLE, wholeWords } from "./decisions";
import { guessProjectType } from "./outputs";
import { maskContacts } from "./text";

const MENTIONED = "Mentioned, but the quick check cannot confirm it.";
const NUMBER = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";

/** Nothing here is ever Confirmed, so a plural or "-ing" ending only adds a question. */
const SEARCH: [DecisionId, RegExp][] = [
  ["deliverable", wholeWords("(?:website|web\\s+site|site|web\\s+page|landing\\s+page|online\\s+store|app|logo|poster|brochure|video)s?")],
  ["purpose", wholeWords("(?:order|booking|appointment|sell|gallery|portfolio|contact\\s+form|enquiry|login|payment)(?:s|es|ing)?")],
  ["size", wholeWords(`${NUMBER}[\\s-]*(?:page|screen|design|post)s?`)],
  ["deadline", wholeWords("(?:deadline|launch|before|week|month|today|tomorrow)s?")],
  ["content", wholeWords("(?:photo|image|picture|text|content)s?")],
  ["done", wholeWords("(?:finished|done|complete)\\s+when")],
  ["look", wholeWords("(?:colour|color|design|style)s?")],
  ["budget", /(?<![\p{L}\p{N}])(?:budget|price|cost|rupees)s?(?![\p{L}\p{N}])|[₹$]/iu],
  ["hosting", wholeWords("domain|hosting")],
];

export function quickPoints(text: string): Point[] {
  // With nothing proposed by an AI, the check returns just our own vague words.
  const vague = checkPoints(text, []).points;
  const masked = maskContacts(text);

  const matched = SEARCH.flatMap(([decision, words]): Point[] => {
    if (vague.some((p) => p.decision === decision)) return [];
    const match = words.exec(masked);
    if (!match) return [];
    const start = match.index;
    const end = start + match[0].length;
    return [
      {
        id: "",
        label: "unclear",
        category: DECISIONS[decision].category,
        decision,
        title: DECISIONS[decision].title,
        reason: MENTIONED,
        quote: { text: text.slice(start, end), start, end },
        exclusion: false,
      },
    ];
  });

  const points = [...vague, ...matched];
  if (guessProjectType(text, points) !== "website") return points;
  return points.map((p) => (p.decision === "size" && p.reason === MENTIONED ? { ...p, title: WEBSITE_SIZE_TITLE } : p));
}
