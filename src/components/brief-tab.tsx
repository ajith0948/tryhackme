"use client";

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
    <div className="space-y-8 pt-2">
      <p className="text-sm text-muted-foreground">Click any line to edit it. Enter saves, Escape cancels.</p>

      <section aria-labelledby="brief-title" className="space-y-5">
        <h3 id="brief-title" className="text-lg font-semibold text-navy">
          Project brief
        </h3>
        {draft.brief.map((field) => (
          <LineGroup key={field.id} list={field.id} heading={field.heading} lines={field.lines} dispatch={dispatch} />
        ))}
      </section>

      <section aria-labelledby="checklist-title" className="space-y-3">
        <h3 id="checklist-title" className="text-lg font-semibold text-navy">
          Deliverables checklist
        </h3>
        {draft.checklist.length === 0 && (
          <p className="text-muted-foreground">
            {draft.edited ? "No items." : "Nothing is confirmed yet, so there is nothing to list."}
          </p>
        )}
        <LineGroup list="checklist" heading="Deliverables checklist" lines={draft.checklist} dispatch={dispatch} />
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
    <div className="space-y-1">
      {!isChecklist && <h4 className="font-semibold">{heading}</h4>}
      {lines.length > 0 && (
        <ul className="space-y-1">
          {lines.map((line) => (
            <li key={line.id}>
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
