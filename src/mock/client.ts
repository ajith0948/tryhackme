/** DEMO DATA. Deleted when the two halves are joined (docs/JOIN.md). */
import type { RunQuickScan, VagueHit } from "@/contract";

export const quickScan: RunQuickScan = (text) => {
  const vague: VagueHit[] = [];
  for (const match of text.matchAll(/\b(modern|simple|quickly|asap)\b/gi)) {
    vague.push({
      word: match[0],
      start: match.index,
      end: match.index + match[0].length,
      why: "People can picture this differently.",
    });
  }
  return { vague, looksLikeThread: false, looksLikeProject: text.trim().split(/\s+/).length >= 2 };
};
