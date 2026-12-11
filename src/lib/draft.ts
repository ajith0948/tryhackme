import type { BriefFieldId, LineSource, ReviewResult } from "@/contract";

/** A line the user can edit. `user` means the user wrote or changed it, so it no longer shows a client quote. */
export interface DraftLine {
  id: string;
  text: string;
  source: LineSource | "user";
  quote: string | null;
}

export interface DraftField {
  id: BriefFieldId;
  heading: string;
  lines: DraftLine[];
}

export interface DraftQuestion {
  id: string;
  text: string;
}

export interface Draft {
  brief: DraftField[];
  checklist: DraftLine[];
  questions: DraftQuestion[];
  moreQuestions: DraftQuestion[];
  /** true once anything has really changed. Used to ask before throwing the edits away. */
  edited: boolean;
}

export type DraftList = BriefFieldId | "checklist";

export type DraftAction =
  | { type: "editLine" | "addLine"; list: DraftList; id: string; text: string }
  | { type: "removeLine"; list: DraftList; id: string }
  | { type: "editQuestion"; id: string; text: string }
  | { type: "removeQuestion" | "useQuestion"; id: string } // use: from moreQuestions to the end of questions
  | { type: "moveQuestion"; id: string; by: -1 | 1 };

/** An id for a line or question the user adds. `crypto.randomUUID` only exists on https and localhost. */
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function createDraft(result: ReviewResult): Draft {
  return {
    brief: result.brief.map((field) => ({
      id: field.id,
      heading: field.heading,
      lines: field.lines.map((line) => ({ id: line.id, text: line.text, source: line.source, quote: line.quote })),
    })),
    checklist: result.checklist.map((item) => ({ id: item.id, text: item.text, source: "client", quote: item.quote })),
    questions: result.questions.map((q) => ({ id: q.id, text: q.text })),
    moreQuestions: result.moreQuestions.map((q) => ({ id: q.id, text: q.text })),
    edited: false,
  };
}

/** Trims the ends and turns line breaks into spaces, so every line and question stays one line when copied. */
function clean(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").trim();
}

/** Never changes the draft it is given. An action that changes nothing returns the same draft. */
export function draftReducer(draft: Draft, action: DraftAction): Draft {
  switch (action.type) {
    case "editLine": {
      const text = clean(action.text);
      return changeLines(draft, action.list, (lines) => {
        const at = lines.findIndex((line) => line.id === action.id);
        if (at < 0) return null;
        if (text === "") return lines.filter((_, i) => i !== at);
        if (text === lines[at].text) return null;
        return lines.map((line, i) => (i === at ? { id: line.id, text, source: "user", quote: null } : line));
      });
    }
    case "addLine": {
      const text = clean(action.text);
      return changeLines(draft, action.list, (lines) => {
        if (text === "" || lines.some((line) => line.id === action.id)) return null;
        return [...lines, { id: action.id, text, source: "user", quote: null }];
      });
    }
    case "removeLine":
      return changeLines(draft, action.list, (lines) =>
        lines.some((line) => line.id === action.id) ? lines.filter((line) => line.id !== action.id) : null,
      );
    case "editQuestion": {
      const text = clean(action.text);
      return changeQuestions(draft, (questions) => {
        const at = questions.findIndex((q) => q.id === action.id);
        if (at < 0) return null;
        if (text === "") return questions.filter((_, i) => i !== at);
        if (text === questions[at].text) return null;
        return questions.map((q, i) => (i === at ? { id: q.id, text } : q));
      });
    }
    case "removeQuestion":
      return changeQuestions(draft, (questions) =>
        questions.some((q) => q.id === action.id) ? questions.filter((q) => q.id !== action.id) : null,
      );
    case "moveQuestion":
      return changeQuestions(draft, (questions) => {
        const from = questions.findIndex((q) => q.id === action.id);
        const to = from + action.by;
        if (from < 0 || to < 0 || to >= questions.length) return null;
        const moved = [...questions];
        [moved[from], moved[to]] = [moved[to], moved[from]];
        return moved;
      });
    case "useQuestion": {
      const question = draft.moreQuestions.find((q) => q.id === action.id);
      if (!question) return draft;
      return {
        ...draft,
        questions: [...draft.questions, question],
        moreQuestions: draft.moreQuestions.filter((q) => q.id !== action.id),
        edited: true,
      };
    }
  }
}

/** `change` returns the new lines, or null for "nothing to change". */
function changeLines(draft: Draft, list: DraftList, change: (lines: DraftLine[]) => DraftLine[] | null): Draft {
  const current = list === "checklist" ? draft.checklist : draft.brief.find((field) => field.id === list)?.lines;
  if (!current) return draft;
  const next = change(current);
  if (next === null) return draft;
  if (list === "checklist") return { ...draft, checklist: next, edited: true };
  return {
    ...draft,
    brief: draft.brief.map((field) => (field.id === list ? { ...field, lines: next } : field)),
    edited: true,
  };
}

function changeQuestions(draft: Draft, change: (questions: DraftQuestion[]) => DraftQuestion[] | null): Draft {
  const next = change(draft.questions);
  return next === null ? draft : { ...draft, questions: next, edited: true };
}
