"use client";

import { ArrowDown, ArrowUp, ChevronDown, CircleDashed, Pencil, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LineEditor } from "@/components/editable-line";
import { SendQuestions } from "@/components/send-questions";
import { Button } from "@/components/ui/button";
import type { Draft, DraftAction, DraftQuestion } from "@/lib/draft";

interface QuestionsTabProps {
  draft: Draft;
  dispatch(action: DraftAction): void;
  /** After the client's reply, the message to send thanks them for their answers. */
  followUp?: boolean;
}

export function QuestionsTab({ draft, dispatch, followUp = false }: QuestionsTabProps) {
  // After a question moves, goes away or is added, keyboard focus goes to the first of these that can take it.
  const focusAfter = useRef<string[] | null>(null);

  useEffect(() => {
    const candidates = focusAfter.current;
    if (!candidates) return;
    focusAfter.current = null;
    for (const id of candidates) {
      const element = document.getElementById(id) as HTMLButtonElement | null;
      if (element && !element.disabled) {
        element.focus();
        return;
      }
    }
  });

  const { questions, moreQuestions } = draft;

  /** When a question goes away: the next question, then the previous one, then the heading. */
  function neighbours(id: string): string[] {
    const index = questions.findIndex((question) => question.id === id);
    const next = questions[index + 1];
    const previous = questions[index - 1];
    return [
      ...(next ? [`question-${next.id}-text`] : []),
      ...(previous ? [`question-${previous.id}-text`] : []),
      "questions-title",
    ];
  }

  // The handlers work on ids, not positions: an edit saved a moment late must still hit the right question.
  function move(id: string, by: -1 | 1) {
    const wanted = by === -1 ? "up" : "down";
    focusAfter.current = [`question-${id}-${wanted}`, `question-${id}-${wanted === "up" ? "down" : "up"}`];
    dispatch({ type: "moveQuestion", id, by });
  }

  function remove(id: string) {
    focusAfter.current = neighbours(id);
    dispatch({ type: "removeQuestion", id });
  }

  function edit(id: string, text: string, by: "enter" | "blur") {
    // Focus only moves when the user pressed Enter. Clicking away must not pull focus somewhere else.
    if (by === "enter" && text.trim() === "") focusAfter.current = neighbours(id);
    dispatch({ type: "editQuestion", id, text });
  }

  return (
    <div className="space-y-5 pt-2">
      <h3 id="questions-title" tabIndex={-1} className="text-lg font-semibold text-ink outline-none">
        Questions for your client
      </h3>

      {questions.length === 0 ? (
        <p className="flex items-center gap-2.5 rounded-2xl border border-dashed bg-card px-4 py-4 text-sm leading-6 text-muted-foreground">
          <CircleDashed aria-hidden="true" className="size-5 shrink-0 text-[#64738a]" />
          No questions left.
        </p>
      ) : (
        <ol role="list" className="space-y-2">
          {questions.map((question, index) => (
            <QuestionRow
              key={question.id}
              question={question}
              number={index + 1}
              isFirst={index === 0}
              isLast={index === questions.length - 1}
              onEdit={(text, by) => edit(question.id, text, by)}
              onMove={(by) => move(question.id, by)}
              onRemove={() => remove(question.id)}
            />
          ))}
        </ol>
      )}

      {questions.length > 0 && (
        <p className="flex items-start gap-2.5 rounded-2xl bg-brand-soft px-4 py-3 text-sm leading-6 text-[#2c4a85]">
          <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <span className="min-w-0 break-words">
            Ask these before you start. You can edit, reorder or remove any of them.
          </span>
        </p>
      )}

      <SendQuestions questions={questions} followUp={followUp} />

      {moreQuestions.length > 0 && (
        <details className="group rounded-2xl border bg-panel">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl px-4 py-2 font-medium text-ink outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring">
            More questions ({moreQuestions.length})
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 text-brand transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <ul role="list" className="space-y-2 px-3 pb-3 sm:px-4">
            {moreQuestions.map((question) => (
              <li key={question.id} className="flex items-start gap-2 rounded-xl bg-card px-3 py-1 shadow-sm">
                <p className="min-w-0 flex-1 py-2.5 text-[15px] leading-6 break-words">{question.text}</p>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={`Add to your questions: ${question.text}`}
                  onClick={() => {
                    focusAfter.current = [`question-${question.id}-text`];
                    dispatch({ type: "useQuestion", id: question.id });
                  }}
                  className="mt-0.5 h-11 shrink-0 gap-1 rounded-xl bg-brand-soft px-3 text-primary transition-transform hover:-translate-y-0.5 hover:bg-brand-soft focus-visible:ring-4 focus-visible:ring-brand/20 motion-reduce:transform-none sm:h-9"
                >
                  <Plus aria-hidden="true" />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

interface QuestionRowProps {
  question: DraftQuestion;
  number: number;
  isFirst: boolean;
  isLast: boolean;
  onEdit(text: string, by: "enter" | "blur"): void;
  onMove(by: -1 | 1): void;
  onRemove(): void;
}

function QuestionRow({ question, number, isFirst, isLast, onEdit, onMove, onRemove }: QuestionRowProps) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [editing]);

  const iconButton =
    "size-11 shrink-0 rounded-xl text-muted-foreground hover:bg-panel focus-visible:opacity-100 sm:size-9 pointer-fine:sm:opacity-0 pointer-fine:sm:group-focus-within/row:enabled:opacity-100 pointer-fine:sm:group-hover/row:enabled:opacity-100";

  return (
    <li
      className="group/row flex animate-fade-up flex-col gap-1 rounded-2xl border bg-card px-2 py-2 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-panel motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:transform-none sm:flex-row sm:items-start sm:px-3"
      style={{ animationDelay: `${Math.min(number - 1, 8) * 60}ms` }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-1">
        <span
          aria-hidden="true"
          className="w-9 shrink-0 py-1.5 pl-1 text-2xl leading-8 font-bold tracking-tight text-brand tabular-nums"
        >
          {String(number).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <LineEditor
              initial={question.text}
              label={`Edit question ${number}`}
              onSave={(text, by) => {
                refocus.current = by === "enter";
                setEditing(false);
                onEdit(text, by);
              }}
              onCancel={() => {
                refocus.current = true;
                setEditing(false);
              }}
            />
          ) : (
            <button
              ref={button}
              id={`question-${question.id}-text`}
              type="button"
              onClick={() => setEditing(true)}
              aria-label={`Edit question ${number}: ${question.text}`}
              className="flex min-h-11 w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[15px] leading-6 break-words text-ink outline-none transition-colors hover:bg-panel focus-visible:bg-panel focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:py-1.5 sm:text-base"
            >
              <span className="min-w-0 flex-1">{question.text}</span>
              <Pencil aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-brand opacity-60 sm:opacity-40 sm:group-hover/row:opacity-90" />
            </button>
          )}
        </div>
      </div>
      <div className="flex justify-end sm:shrink-0">
        <Button
          id={`question-${question.id}-up`}
          type="button"
          variant="ghost"
          disabled={isFirst}
          aria-label={`Move question ${number} up`}
          onClick={() => onMove(-1)}
          className={`${iconButton} hover:text-primary`}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          id={`question-${question.id}-down`}
          type="button"
          variant="ghost"
          disabled={isLast}
          aria-label={`Move question ${number} down`}
          onClick={() => onMove(1)}
          className={`${iconButton} hover:text-primary`}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Remove question ${number}`}
          onClick={onRemove}
          className={`${iconButton} hover:text-destructive`}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
