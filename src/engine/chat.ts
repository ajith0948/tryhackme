/**
 * Pasted chats (Round 3 improvement 2, "only the client confirms"). Runs in the browser too: no Zod, no AI and no Node
 * imports here.
 *
 * A chat is a WhatsApp export ("12/12/26, 7:02 pm - Ravi: ...", "[12/12/26, 7:02:10 PM] Ravi: ...") or plain
 * "Name: message" lines. Each line with a name starts a message; the lines after it, up to the next name, belong to
 * that message. The user says which name is the client. Only the client's messages can confirm anything. The other
 * person's lines (the freelancer's) become "You proposed", and never facts.
 */

// Group 1: the name. "12/12/26, 7:02 pm - Ravi: ..." or "[12/12/26, 7:02:10 PM] Ravi: ..."
const EXPORT_HEADER =
  /^[\u200e\u200f]?\[?\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?(?:\]\s*|\s+-\s+)(?:([^:\n]{1,60}?):\s?)?/iu;
// Group 1: the name. "Ravi: ...", "Ravi Kumar: ...", up to four words.
const NAMED_HEADER = /^(\p{L}[\p{L}\p{M}\p{N}.'_-]*(?: [\p{L}\p{M}\p{N}.'_-]+){0,3}):[^\S\r\n]+(?=\S)/u;

export interface ChatMessage {
  /** As written, e.g. "Ravi Kumar". null for a WhatsApp system line ("Messages are end-to-end encrypted"). */
  speaker: string | null;
  /** The whole line or lines, header included. */
  start: number;
  end: number;
  /** Where the words after "Name:" start. */
  contentStart: number;
}

export interface ParsedChat {
  /** Every name, in the order each first wrote. */
  speakers: string[];
  messages: ChatMessage[];
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

interface Header {
  speaker: string | null;
  length: number;
  exported: boolean;
}

function header(line: string): Header | null {
  const exported = EXPORT_HEADER.exec(line);
  if (exported) return { speaker: exported[1]?.trim() || null, length: exported[0].length, exported: true };
  const named = NAMED_HEADER.exec(line);
  if (named) return { speaker: named[1].trim(), length: named[0].length, exported: false };
  return null;
}

/**
 * The messages of a pasted chat, or null when the text is not a chat: at least two exported lines, or at least three
 * "Name:" lines with a name used twice (the same test the paste box uses to spot a chat).
 */
export function parseChat(text: string): ParsedChat | null {
  const lines: { start: number; end: number; head: Header | null }[] = [];
  for (const m of text.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)) {
    if (m[0] === "" && m.index >= text.length) break;
    const body = m[0].replace(/[\r\n]+$/, "");
    const lead = body.length - body.trimStart().length;
    const head = header(body.trimStart());
    lines.push({ start: m.index, end: m.index + body.length, head: head ? { ...head, length: head.length + lead } : null });
  }

  const exportedCount = lines.filter((line) => line.head?.exported).length;
  const named = lines.flatMap((line) => (line.head && !line.head.exported && line.head.speaker ? [line.head.speaker.toLowerCase()] : []));
  const isChat = exportedCount >= 2 || (named.length >= 3 && new Set(named).size < named.length);
  if (!isChat) return null;
  // In an export, a plain "Name:" line inside a message is part of that message, not a new speaker.
  const exportOnly = exportedCount >= 2;

  const messages: ChatMessage[] = [];
  for (const line of lines) {
    const head = line.head && (!exportOnly || line.head.exported) ? line.head : null;
    if (head) {
      messages.push({ speaker: head.speaker, start: line.start, end: line.end, contentStart: line.start + head.length });
    } else if (messages.length > 0) {
      messages[messages.length - 1].end = line.end;
    }
  }

  const speakers: string[] = [];
  for (const message of messages) {
    if (message.speaker && !speakers.some((name) => sameName(name, message.speaker!))) speakers.push(message.speaker);
  }
  return speakers.length >= 1 ? { speakers, messages } : null;
}

/** Keeps the characters at the positions `keep` says, and turns every other one into a space (line breaks stay). */
function only(text: string, keep: (at: number) => boolean): string {
  let out = "";
  for (let at = 0; at < text.length; at++) {
    const c = text[at];
    out += keep(at) || c === "\n" || c === "\r" ? c : " ";
  }
  return out;
}

export interface SpeakerViews {
  speakers: string[];
  client: string;
  /** Same length as the text: only the client's own words are left (their replies after `chatEnd` too). */
  client_: string;
  /** Same length as the text: only the other people's words in the chat are left. */
  others: string;
}

/**
 * Splits the text by who wrote it. `chatEnd`: where the pasted chat ends. Everything after it (the client's replies,
 * pasted later into the reply box) is the client's. Null when the chat part is not a chat, or `client` is not one of
 * its names: then the whole text is read as the client's, as before.
 */
export function speakerViews(text: string, client: string, chatEnd: number = text.length): SpeakerViews | null {
  const end = Math.max(0, Math.min(chatEnd, text.length));
  const chat = parseChat(text.slice(0, end));
  if (!chat) return null;
  const name = chat.speakers.find((speaker) => sameName(speaker, client));
  if (!name) return null;

  const owner = new Array<"client" | "other" | null>(text.length).fill(null);
  for (const message of chat.messages) {
    const who = message.speaker === null ? null : sameName(message.speaker, name) ? "client" : "other";
    for (let at = message.contentStart; at < message.end; at++) owner[at] = who;
  }
  for (let at = end; at < text.length; at++) owner[at] = "client";

  return {
    speakers: chat.speakers,
    client: name,
    client_: only(text, (at) => owner[at] === "client"),
    others: only(text, (at) => owner[at] === "other"),
  };
}
