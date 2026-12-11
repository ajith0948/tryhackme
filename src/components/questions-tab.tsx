"use client";

import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LineEditor } from "@/components/editable-line";
import { Button } from "@/components/ui/button";
import type { Draft, DraftAction, DraftQuestion } from "@/lib/draft";

interface QuestionsTabProps {
  draft: Draft;
  dispatch(action: DraftAction): void;
}

export function QuestionsTab({ draft, dispatch }: QuestionsTabProps) {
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
    <div className="space-y-6 pt-2">
      <div className="space-y-1">
        <h3 id="questions-title" tabIndex={-1} className="text-lg font-semibold text-navy outline-none">
          Questions for your client
        </h3>
        <p className="text-sm text-muted-foreground">
          Ask these before you start. You can edit, reorder or remove any of them.
        </p>
      </div>

      {questions.length === 0 ? (
        <p className="text-muted-foreground">No questions left.</p>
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

      {moreQuestions.length > 0 && (
        <details className="group rounded-lg bg-panel">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            More questions ({moreQuestions.length})
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <ul role="list" className="space-y-2 px-3 pb-3">
            {moreQuestions.map((question) => (
              <li key={question.id} className="flex items-start gap-2">
                <p className="min-w-0 flex-1 py-2 break-words">{question.text}</p>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={`Add to your questions: ${question.text}`}
                  onClick={() => {
                    focusAfter.current = [`question-${question.id}-text`];
                    dispatch({ type: "useQuestion", id: question.id });
                  }}
                  className="h-11 shrink-0 gap-1 px-3 sm:h-8"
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

  const iconButton = "size-11 shrink-0 sm:size-8";

  return (
    <li className="flex flex-col gap-1 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-1">
        <span aria-hidden="true" className="w-7 shrink-0 py-2 text-right font-semibold text-navy sm:py-1">
          {number}.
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
              className="min-h-11 w-full rounded-md px-2 py-2 text-left break-words outline-none hover:bg-panel focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:py-1"
            >
              {question.text}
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
          className={iconButton}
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
          className={iconButton}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Remove question ${number}`}
          onClick={onRemove}
          className={iconButton}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
