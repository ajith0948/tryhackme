/** Instant checks while the user types. Runs in the browser: no Zod, no AI and no Node imports here. */
import type { RunQuickScan } from "@/contract";
import { parseChat } from "./chat";
import { maskContacts } from "./text";
import { findVague } from "./vague";

// "12/12/26, 7:02 pm - Ravi: ..." or "[12/12/26, 7:02:10 PM] Ravi: ..."
const CHAT_EXPORT =
  /^[\u200e\u200f]?\[?\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?(?:\]\s*|\s+-\s+)[^:]+:/i;
const NAMED_LINE = /^(\p{L}[\p{L}\p{M}\p{N}.'_-]*(?: [\p{L}\p{M}\p{N}.'_-]+){0,3}):\s+\S/u;

function looksLikeThread(text: string): boolean {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  if (lines.filter((line) => CHAT_EXPORT.test(line)).length >= 2) return true;
  const names = lines.flatMap((line) => {
    const name = NAMED_LINE.exec(line)?.[1];
    return name ? [name.toLowerCase()] : [];
  });
  return names.length >= 3 && new Set(names).size < names.length;
}

const GREETINGS = new Set(
  "hi hello hey hii there good morning afternoon evening thanks thank you".split(" "),
);

function looksLikeProject(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}'’]+/gu) ?? [];
  return words.length >= 2 && !words.every((word) => GREETINGS.has(word));
}

export const quickScan: RunQuickScan = (text) => ({
  vague: findVague(maskContacts(text)),
  looksLikeThread: looksLikeThread(text),
  looksLikeProject: looksLikeProject(text),
  speakers: looksLikeThread(text) ? (parseChat(text)?.speakers ?? []) : [],
});
