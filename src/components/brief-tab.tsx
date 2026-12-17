"use client";

import { Circle, CircleCheck, CircleDashed, FileText, ListChecks } from "lucide-react";
import { AddLine, EditableLine } from "@/components/editable-line";
import { newId, type Draft, type DraftAction, type DraftLine, type DraftList } from "@/lib/draft";

interface BriefTabProps {
  draft: Draft;
  dispatch(action: DraftAction): void;
}

/** After a line goes away, keyboard focus moves to the "Add line" button of the same list. */
function focusLater(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function BriefTab({ draft, dispatch }: BriefTabProps) {
  return (
    <div className="space-y-6 pt-2">
      <p className="text-sm leading-6 text-muted-foreground">
        A draft built only from what the client said. Click any line to edit it.
      </p>

      <section
        aria-labelledby="brief-title"
        className="animate-fade-up overflow-hidden rounded-xl bg-card shadow-panel motion-reduce:animate-none"
      >
        <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3.5 sm:px-5">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-soft text-ink">
            <FileText className="size-4" />
          </span>
          {/* Focusable, so "See the brief" can move focus here. */}
          <h3 id="brief-title" tabIndex={-1} className="text-base font-medium tracking-[-0.02em] text-ink outline-none">
            Project brief
          </h3>
        </div>
        <div className="divide-y divide-hairline">
          {draft.brief.map((field) => (
            <LineGroup key={field.id} list={field.id} heading={field.heading} lines={field.lines} dispatch={dispatch} />
          ))}
        </div>
      </section>

      <section
        aria-labelledby="checklist-title"
        className="animate-fade-up overflow-hidden rounded-xl bg-card shadow-panel motion-reduce:animate-none"
        style={{ animationDelay: "120ms" }}
      >
        <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3.5 sm:px-5">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-confirmed-bg text-confirmed">
            <ListChecks className="size-4" />
          </span>
          <h3 id="checklist-title" className="text-base font-medium tracking-[-0.02em] text-ink">
            Deliverables checklist
          </h3>
        </div>
        <div>
          {draft.checklist.length === 0 && (
            <p className="flex items-center gap-2.5 px-4 pt-4 text-sm leading-6 text-muted-foreground sm:px-5">
              <CircleDashed aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 break-words">
                {draft.edited ? "No items." : "Nothing is confirmed yet, so there is nothing to list."}
              </span>
            </p>
          )}
          <LineGroup list="checklist" heading="Deliverables checklist" lines={draft.checklist} dispatch={dispatch} />
        </div>
      </section>
    </div>
  );
}

interface LineGroupProps {
  list: DraftList;
  heading: string;
  lines: DraftLine[];
  dispatch(action: DraftAction): void;
}

/** One brief field, or the checklist: its lines and an "Add line" button. */
function LineGroup({ list, heading, lines, dispatch }: LineGroupProps) {
  const addId = `add-line-${list}`;
  const isChecklist = list === "checklist";

  return (
    <div className="space-y-1.5 px-2.5 py-4 sm:px-3.5">
      {!isChecklist && (
        <h4 className="px-2.5 text-sm font-medium tracking-[-0.01em] text-ink-soft">{heading}</h4>
      )}
      {lines.length > 0 && (
        <ul className="space-y-0.5">
          {lines.map((line, index) => (
            <li
              key={line.id}
              className="flex animate-fade-up items-start gap-0.5 motion-reduce:animate-none"
              style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
            >
              {isChecklist && (
                line.source === "client" ? (
                  <CircleCheck aria-hidden="true" className="mt-3 ml-2 size-5 shrink-0 text-confirmed sm:mt-2.5" />
                ) : (
                  <Circle aria-hidden="true" className="mt-3 ml-2 size-5 shrink-0 text-muted-foreground sm:mt-2.5" />
                )
              )}
              <div className="min-w-0 flex-1">
                <EditableLine
                  line={line}
                  onSave={(text, by) => {
                    dispatch({ type: "editLine", list, id: line.id, text });
                    if (by === "enter" && text.trim() === "") focusLater(addId);
                  }}
                  onRemove={() => {
                    dispatch({ type: "removeLine", list, id: line.id });
                    focusLater(addId);
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <AddLine
        id={addId}
        label={`Add line to ${heading}`}
        onAdd={(text) => dispatch({ type: "addLine", list, id: newId(), text })}
      />
    </div>
  );
}
