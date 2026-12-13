import type { Draft, DraftLine } from "@/lib/draft";

const ADDED_BY_US = "(added by us, please confirm)";

/** The brief as plain text. The client reads this, so the user's own words are marked "added by us". */
export function briefText(draft: Draft): string {
  const fields = draft.brief
    .filter((field) => field.lines.length > 0)
    .map((field) => [field.heading, ...field.lines.map((line) => `- ${briefLine(line)}`)].join("\n"));
  return ["PROJECT BRIEF", ...fields].join("\n\n");
}

function briefLine(line: DraftLine): string {
  if (line.source === "user") return `${line.text} ${ADDED_BY_US}`;
  if (line.source === "client" && line.quote !== null) return `${line.text} ("${line.quote}")`;
  return line.text;
}

export function checklistText(draft: Draft): string {
  if (draft.checklist.length === 0) {
    // "Nothing is confirmed" is only true of the review. If the user emptied the list, say nothing about the client.
    return `DELIVERABLES CHECKLIST\n\n${draft.edited ? "No items." : "Nothing is confirmed yet, so there is nothing to list."}`;
  }
  const lines = draft.checklist.map((line) => `[ ] ${line.source === "user" ? `${line.text} ${ADDED_BY_US}` : line.text}`);
  return ["DELIVERABLES CHECKLIST", lines.join("\n")].join("\n\n");
}

/** The questions, ready to send. Empty when there are none. `followUp` is for questions after the client's reply. */
export function questionsText(draft: Draft, followUp = false): string {
  if (draft.questions.length === 0) return "";
  const numbered = draft.questions.map((question, index) => `${index + 1}. ${question.text}`);
  const opening = followUp
    ? "Thanks for your answers! A few more questions before I start:"
    : "Hi! A few quick questions before I start:";
  return [opening, numbered.join("\n"), "Thank you!"].join("\n\n");
}
