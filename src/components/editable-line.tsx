"use client";

import { Pencil, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DraftLine } from "@/lib/draft";
import { cn } from "@/lib/utils";

/**
 * Clicking away saves, but a moment later. If the click was on Remove or Move, the row below the editor moves up
 * when the editor closes, and the click would miss its button. Waiting lets that click land first.
 */
const BLUR_SAVE_DELAY_MS = 200;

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
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function finish(by: "enter" | "blur" | "escape") {
    if (finished.current) return;
    finished.current = true;
    if (by === "escape") onCancel();
    else onSave(value, by);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // keyCode 229 is the Enter that ends an IME composition in Safari and some phone keyboards.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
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
      onBlur={() => {
        blurTimer.current = setTimeout(() => finish("blur"), BLUR_SAVE_DELAY_MS);
      }}
      onFocus={(event) => {
        if (blurTimer.current) clearTimeout(blurTimer.current);
        blurTimer.current = null;
        event.currentTarget.setSelectionRange(value.length, value.length);
      }}
      className={cn(
        "min-h-11 rounded-xl border-input bg-white px-3 py-2.5 text-base leading-6 text-ink shadow-sm focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 md:text-base",
        className,
      )}
    />
  );
}

interface EditableLineProps {
  line: DraftLine;
  onSave(text: string, by: "enter" | "blur"): void;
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
          onSave(text, by);
        }}
        onCancel={() => {
          refocus.current = true;
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="group/line flex items-start gap-1">
      <div className="min-w-0 flex-1">
        <button
          ref={button}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit line: ${line.text}`}
          className={cn(
            "group/edit flex min-h-11 w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-base leading-6 break-words text-ink outline-none transition-colors hover:bg-panel focus-visible:bg-panel focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:py-1.5",
            line.source === "tbc" && "text-missing",
            line.source === "none" && "text-muted-foreground",
          )}
        >
          <span className="min-w-0 flex-1">{line.text}</span>
          <Pencil
            aria-hidden="true"
            className="mt-1 size-3.5 shrink-0 text-brand opacity-60 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 sm:opacity-40 sm:group-hover/edit:opacity-90 sm:group-focus-visible/edit:opacity-90"
          />
        </button>
        {line.source === "user" && (
          <span className="mt-0.5 ml-2.5 inline-block animate-pop rounded-full bg-brand-soft px-2.5 py-0.5 text-sm font-medium text-primary motion-reduce:animate-none">
            added by you
          </span>
        )}
        {line.source === "client" && line.quote !== null && (
          <span className="mx-2.5 mt-1 block border-l-2 border-brand/30 pl-3 text-sm leading-5 break-words text-muted-foreground italic">
            Client wrote: “{line.quote}”
          </span>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        aria-label={`Remove line: ${line.text}`}
        onClick={onRemove}
        className="size-11 shrink-0 rounded-xl text-muted-foreground transition-opacity hover:bg-panel hover:text-destructive focus-visible:opacity-100 sm:size-9 pointer-fine:sm:opacity-0 pointer-fine:sm:group-focus-within/line:enabled:opacity-100 pointer-fine:sm:group-hover/line:enabled:opacity-100"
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
      className="h-11 gap-1.5 rounded-xl px-3 text-sm font-medium text-primary transition-transform hover:-translate-y-0.5 hover:bg-brand-soft hover:text-primary focus-visible:ring-4 focus-visible:ring-brand/20 motion-reduce:transform-none sm:h-9"
    >
      <Plus aria-hidden="true" />
      Add line
    </Button>
  );
}
