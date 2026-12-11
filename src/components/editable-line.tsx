"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DraftLine } from "@/lib/draft";
import { cn } from "@/lib/utils";

interface LineEditorProps {
  initial: string;
  /** What a screen reader calls the box. */
  label: string;
  /** `by` says how editing ended: Enter, or clicking or tabbing away. */
  onSave(text: string, by: "enter" | "blur"): void;
  onCancel(): void;
  className?: string;
}

/** A text box for one line. Enter or clicking away saves, Escape cancels. */
export function LineEditor({ initial, label, onSave, onCancel, className }: LineEditorProps) {
  const [value, setValue] = useState(initial);
  const finished = useRef(false);

  function finish(by: "enter" | "blur" | "escape") {
    if (finished.current) return;
    finished.current = true;
    if (by === "escape") onCancel();
    else onSave(value, by);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      finish("enter");
    } else if (event.key === "Escape") {
      event.preventDefault();
      finish("escape");
    }
  }

  return (
    <Textarea
      autoFocus
      rows={1}
      value={value}
      aria-label={label}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => finish("blur")}
      onFocus={(event) => event.currentTarget.setSelectionRange(value.length, value.length)}
      className={cn("min-h-11 bg-background md:text-sm", className)}
    />
  );
}

interface EditableLineProps {
  line: DraftLine;
  onSave(text: string): void;
  onRemove(): void;
}

/** One line of the brief or checklist. Click it to edit. */
export function EditableLine({ line, onSave, onRemove }: EditableLineProps) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [editing]);

  if (editing) {
    return (
      <LineEditor
        initial={line.text}
        label={`Edit line: ${line.text}`}
        onSave={(text, by) => {
          refocus.current = by === "enter";
          setEditing(false);
          onSave(text);
        }}
        onCancel={() => {
          refocus.current = true;
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1">
        <button
          ref={button}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit line: ${line.text}`}
          className={cn(
            "min-h-11 w-full rounded-md px-2 py-2 text-left break-words outline-none hover:bg-panel focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:py-1",
            line.source === "tbc" && "text-missing",
            line.source === "none" && "text-muted-foreground",
          )}
        >
          {line.text}
        </button>
        {line.source === "user" && (
          <span className="ml-2 inline-block rounded-full bg-missing-bg px-2 py-0.5 text-sm text-missing">added by you</span>
        )}
        {line.source === "client" && line.quote !== null && (
          <span className="block px-2 text-sm break-words text-muted-foreground">Client wrote: “{line.quote}”</span>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        aria-label={`Remove line: ${line.text}`}
        onClick={onRemove}
        className="size-11 shrink-0 sm:size-8"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

interface AddLineProps {
  /** The id of the button, so focus can be sent back to it. */
  id: string;
  /** For screen readers, e.g. "Add line to Deliverables". */
  label: string;
  onAdd(text: string): void;
}

/** "+ Add line": opens an empty box. */
export function AddLine({ id, label, onAdd }: AddLineProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (!open && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (open) {
    return (
      <LineEditor
        initial=""
        label={label}
        onSave={(text, by) => {
          refocus.current = by === "enter";
          setOpen(false);
          onAdd(text);
        }}
        onCancel={() => {
          refocus.current = true;
          setOpen(false);
        }}
      />
    );
  }

  return (
    <Button
      ref={button}
      id={id}
      type="button"
      variant="ghost"
      aria-label={label}
      onClick={() => setOpen(true)}
      className="h-11 gap-1 px-2 text-sm sm:h-8"
    >
      <Plus aria-hidden="true" />
      Add line
    </Button>
  );
}
