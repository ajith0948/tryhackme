"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { briefText, checklistText, questionsText } from "@/lib/copy-text";
import type { Draft } from "@/lib/draft";
import { cn } from "@/lib/utils";

type Kind = "questions" | "brief" | "checklist";

const BUTTONS: { kind: Kind; label: string; build(draft: Draft, followUp: boolean): string }[] = [
  { kind: "questions", label: "Copy questions", build: (draft, followUp) => questionsText(draft, followUp) },
  { kind: "brief", label: "Copy brief", build: (draft) => briefText(draft) },
  { kind: "checklist", label: "Copy checklist", build: (draft) => checklistText(draft) },
];

const COPIED_FOR_MS = 2000;

/** Text the browser would not copy, shown so it can be selected by hand. `id` is the button that tried. */
export interface BlockedCopy {
  id: string;
  label: string;
  text: string;
}

/**
 * Copies text to the clipboard. The button whose id is in `copied` shows "Copied" for a moment, and one toast says
 * "Copied" (once, for screen readers too). If the browser blocks the clipboard, `blocked` holds the text instead.
 */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<BlockedCopy | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(id: string, label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setBlocked(null);
      setCopied(id);
      toast.success("Copied", { id: "copied" });
    } catch {
      // The browser said no (or has no clipboard). Show the text so it can be selected by hand.
      setCopied(null);
      setBlocked({ id, label, text });
    }
  }

  /** Close the "blocked" box and put keyboard focus back on the button that opened it. */
  function closeBlocked() {
    if (blocked) {
      const { id } = blocked;
      requestAnimationFrame(() => document.getElementById(id)?.focus());
    }
    setBlocked(null);
  }

  return { copied, blocked, copy, closeBlocked };
}

/**
 * What a copy button shows: its label, or "Copied" for a moment. The button keeps its name (`aria-label`), so a
 * screen reader hears "Copied" once, from the toast, and not again from the button.
 */
export function CopyLabel({ done, children }: { done: boolean; children: ReactNode }) {
  return done ? (
    <span className="inline-flex animate-pop items-center gap-2 motion-reduce:animate-none">
      <Check aria-hidden="true" className="size-4" />
      Copied
    </span>
  ) : (
    <>
      <Copy aria-hidden="true" className="size-4" />
      {children}
    </>
  );
}

/** The box shown when the browser blocks the clipboard. */
export function CopyFallback({ blocked, onClose }: { blocked: BlockedCopy | null; onClose(): void }) {
  if (!blocked) return null;
  return (
    <div className="animate-fade-up space-y-2 rounded-2xl border border-destructive/60 bg-card p-4 shadow-panel motion-reduce:animate-none">
      <p role="alert" className="text-sm leading-6 text-ink">
        Copying is blocked here. Select the text below and copy it.
      </p>
      <Textarea
        autoFocus
        readOnly
        value={blocked.text}
        aria-label={`${blocked.label}: text to copy`}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="max-h-64 min-h-32 rounded-xl border-input bg-[#fcfdff] p-3 text-sm leading-6 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 md:text-sm"
      />
      <Button
        type="button"
        variant="ghost"
        onClick={onClose}
        className="h-11 rounded-xl bg-brand-soft px-4 text-primary hover:bg-brand-soft hover:text-primary"
      >
        Close
      </Button>
    </div>
  );
}

interface CopyBarProps {
  draft: Draft;
  /** After the client's reply, the questions start by thanking them for their answers. */
  followUp?: boolean;
}

/** The three copy buttons, visible on every tab. The verdict card above holds the main action, so these stay quiet. */
export function CopyBar({ draft, followUp = false }: CopyBarProps) {
  const { copied, blocked, copy, closeBlocked } = useCopy();

  return (
    <div className="space-y-3 py-3">
      <div className="flex flex-wrap gap-2">
        {BUTTONS.map(({ kind, label, build }) => {
          const text = build(draft, followUp);
          const id = `copy-${kind}`;
          const done = copied === id;
          return (
            <Button
              key={kind}
              id={id}
              type="button"
              variant="ghost"
              aria-label={label}
              disabled={text === ""}
              onClick={() => copy(id, label, text)}
              className={cn(
                "h-11 min-w-0 gap-2 rounded-xl bg-brand-soft px-4 text-sm font-semibold text-primary transition-all hover:-translate-y-0.5 hover:bg-brand-soft hover:text-primary focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transform-none motion-reduce:transition-none",
                kind === "questions" ? "w-full xl:w-auto" : "flex-1 xl:flex-none",
                done && "bg-confirmed text-white hover:bg-confirmed hover:text-white",
              )}
            >
              <CopyLabel done={done}>{label}</CopyLabel>
            </Button>
          );
        })}
      </div>
      <CopyFallback blocked={blocked} onClose={closeBlocked} />
    </div>
  );
}
