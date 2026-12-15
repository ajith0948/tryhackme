/**
 * The plain words the verdict card and the reply box use. Kept apart from the components so they can be tested.
 * See docs/CHATS.md, "The results card".
 */
import type { Verdict, VerdictKind } from "@/lib/chats";

export const VERDICT_TITLE: Record<VerdictKind, string> = {
  ready: "You're good to go",
  almost: "Nearly there",
  open: "Not ready yet",
  quick: "Quick check only",
};

export function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

export interface VerdictContext {
  /** The client has replied at least once. */
  afterReply: boolean;
  /** The newest review itself found nothing to ask (the user did not just remove the questions). */
  nothingAsked: boolean;
  /** The newest reply confirmed something: there is at least one row under "Answered in the reply". */
  replyConfirmed: boolean;
}

/** The one plain line under the verdict's title. */
export function verdictLine(
  { kind, toAsk }: Verdict,
  { afterReply, nothingAsked, replyConfirmed }: VerdictContext,
): string {
  const questions = `${toAsk} ${plural(toAsk, "question", "questions")}`;
  switch (kind) {
    case "ready":
      // "The reply answered everything" only when it really did: nothing is asked, and the reply itself confirmed
      // something. A reply that only agrees ("Yes, all of that is right") leaves nothing to ask, but answered nothing.
      return afterReply && nothingAsked && replyConfirmed
        ? "The reply answered everything. Check the brief, then start the work."
        : "Nothing left to ask. Check the brief, then start the work.";
    case "almost":
      return `Ask ${toAsk} more ${plural(toAsk, "question", "questions")}, then you're good to go.`;
    case "open":
      return afterReply
        ? `Ask these ${questions}, then you're good to go.`
        : `Ask these ${questions} first. When the client answers, paste their reply under their message.`;
    case "quick":
      return "The AI was unavailable, so nothing could be confirmed yet. Try again for a full review.";
  }
}

/** A word from the topic that an item may repeat without adding anything: "Domain name and hosting" says no more than "Domain and hosting". */
const FILLER = new Set(["a", "an", "the", "of", "and", "or", "for", "name", "names"]);
const COUNT_WORD = "(?:\\d[\\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * An item without the topic's own words: "Budget of 30,000 rupees" under Budget is "30,000 rupees", "Payment by UPI"
 * under Payment is "UPI", "Three pages" under Pages is "Three". Empty when the item only repeats the topic.
 */
function withoutTopic(topic: string, item: string): string {
  const name = topic.trim();
  // The engine's title when the AI's own was not good enough: The client said "I'll send the photos". Under "Answered
  // in the reply" the client's words are enough.
  let text = item.trim().replace(/^The client said "([\s\S]+)"$/u, "$1");
  if (name === "") return text;
  const lead = new RegExp(`^${escapeRegExp(name)}(?:\\s*[:\\-\u2013]\\s*|\\s+(?:of|by|is|are)\\s+|\\s+|$)`, "i");
  text = text.replace(lead, "").trim();
  const topicWords = new Set(words(name));
  // Only the topic over again: every word is the topic's (or filler), and every word of the topic is there.
  // Not for a choice: under "Delivery or pickup", "Pickup" is an answer, and so is "Delivery and pickup" (both).
  const textWords = new Set(words(text));
  const onlyTopic =
    !topicWords.has("or") &&
    [...textWords].every((word) => topicWords.has(word) || FILLER.has(word)) &&
    [...topicWords].every((word) => FILLER.has(word) || textWords.has(word));
  if (onlyTopic) return "";
  // "Three pages" under Pages: the count alone is enough. "Three pages: Home, Menu and Contact": the names are enough.
  if (topicWords.size === 1) {
    const stem = escapeRegExp(name.toLowerCase().replace(/s$/, ""));
    const counted = new RegExp(
      `^(${COUNT_WORD})\\s+${stem}s?(?:\\s*[:\\-–—]\\s*(?<after>\\S.*)|\\s*\\((?<inside>[^()]+)\\))?$`,
      "isu",
    ).exec(text);
    if (counted) return counted.groups?.after ?? counted.groups?.inside ?? counted[1];
  }
  return text;
}

/**
 * The first letter in lower case, for an item in the middle of a sentence, when the client wrote that word in lower
 * case ("pickup only, no delivery"). A word the client wrote with a capital stays: names ("Google"), acronyms ("UPI").
 * `unwritten`: what to do when the client's words do not show the word at all.
 */
function inSentence(text: string, quote: string, unwritten: "keep" | "lower"): string {
  const word = /^[\p{L}][\p{L}\p{M}'\u2019]*/u.exec(text)?.[0];
  if (!word) return text;
  const lowered = word[0].toLowerCase() + word.slice(1);
  if (lowered === word) return text;
  // An acronym or a word with a capital inside ("UPI", "iPhone") is never lowered.
  if (word.slice(1) !== word.slice(1).toLowerCase()) return text;
  const lower = text.replace(word, lowered);
  const found = new RegExp(`(?<![\\p{L}\\p{M}])${escapeRegExp(word)}(?![\\p{L}\\p{M}])`, "gu");
  if (new RegExp(`(?<![\\p{L}\\p{M}])${escapeRegExp(lowered)}(?![\\p{L}\\p{M}])`, "u").test(quote)) return lower;
  let seen = false;
  for (const match of quote.matchAll(found)) {
    seen = true;
    // A capital in the middle of a sentence is a name: keep it. At the start of a sentence it is only the start.
    if (match.index > 0 && !/[.!?\n]\s*$/.test(quote.slice(0, match.index))) return text;
  }
  return seen || unwritten === "lower" ? lower : text;
}

/** "A, B and C". Items with their own commas are kept apart with semicolons: "A, B; C". */
function listWords(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.some((part) => part.includes(","))) return parts.join("; ");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** One Confirmed point as the "Answered in the reply" list gets it: its title, and the client's own words. */
export interface AnsweredPoint {
  text: string;
  quote: string;
}

const ALREADY_NO = /^(no|not|don['\u2019]t|without)\b/i;

/**
 * What goes after the topic in an "Answered in the reply" row, without saying the topic twice.
 * What the client wants comes first, then what they do not want in plain words:
 * "Pickup only, no delivery" and "Write the text, send the photos and make the logo".
 * Empty when the items only repeat the topic.
 */
export function answeredText(topic: string, wanted: AnsweredPoint[], unwanted: AnsweredPoint[] = []): string {
  const tidy = (points: AnsweredPoint[]) => {
    const seen = new Set<string>();
    return points
      .map((point) => ({ text: withoutTopic(topic, point.text), quote: point.quote }))
      .filter((point) => {
        const key = point.text.toLowerCase();
        if (point.text === "" || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  };
  const yes = tidy(wanted);
  const no = tidy(unwanted).filter((point) => !yes.some((other) => other.text.toLowerCase() === point.text.toLowerCase()));
  const yesParts = yes.map((point, index) => (index === 0 ? point.text : inSentence(point.text, point.quote, "keep")));
  const noParts = no.map((point) => {
    const text = inSentence(point.text, point.quote, "lower");
    return ALREADY_NO.test(text) ? text : `no ${text}`;
  });
  const wantedText = listWords(yesParts);
  const unwantedText = listWords(noParts);
  if (wantedText === "") return unwantedText;
  if (unwantedText === "") return wantedText;
  return `${wantedText}${wantedText.includes(";") || unwantedText.includes(";") ? ";" : ","} ${unwantedText}`;
}

/** "5 unclear (2 answered in the reply)", for the summary strip and the hidden "Review finished" heading. */
export function unclearWords(unclear: number, answered: number): string {
  return answered > 0 ? `${unclear} unclear (${answered} answered in the reply)` : `${unclear} unclear`;
}

/** Words that alone are not an answer: "ok", "yes", "thanks", greetings and the like. */
const NOT_AN_ANSWER = new Set(
  (
    "ok okay okk okie k kk yes yeah yep yup ya no nope not sure fine alright right cool great nice perfect noted " +
    "done that that's thats it it's its is all " +
    "thanks thank thankyou thx you sir madam hi hello hey hii there good morning afternoon evening"
  ).split(" "),
);

/**
 * A reply says something: it is not empty, not only words like "ok", "yes" or "thanks", and a short answer counts
 * ("UPI only", "5 pages", "No delivery"). Any number is an answer.
 */
export function looksLikeAnswer(text: string): boolean {
  if (/\p{N}/u.test(text)) return true;
  const found = text.toLowerCase().match(/[\p{L}\p{M}\p{N}'\u2019]+/gu) ?? [];
  return found.length > 0 && !found.every((word) => NOT_AN_ANSWER.has(word));
}
