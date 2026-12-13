"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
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

interface CopyBarProps {
  draft: Draft;
  /** After the client's reply, the questions start by thanking them for their answers. */
  followUp?: boolean;
}

/** The three copy buttons, visible on every tab. */
export function CopyBar({ draft, followUp = false }: CopyBarProps) {
  const [copied, setCopied] = useState<Kind | null>(null);
  const [blocked, setBlocked] = useState<{ kind: Kind; label: string; text: string } | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  /** Close the "blocked" box and put keyboard focus back on the button that opened it. */
  function closeBlocked() {
    if (blocked) {
      const id = `copy-${blocked.kind}`;
      requestAnimationFrame(() => document.getElementById(id)?.focus());
    }
    setBlocked(null);
  }

  async function copy(kind: Kind, label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setBlocked(null);
      setCopied(kind);
      toast.success("Copied", { id: "copied" });
    } catch {
      // The browser said no (or has no clipboard). Show the text so it can be selected by hand.
      setCopied(null);
      setBlocked({ kind, label, text });
    }
  }

  return (
    <div className="space-y-3 py-3">
      <div className="flex flex-wrap gap-2">
        {BUTTONS.map(({ kind, label, build }) => {
          const text = build(draft, followUp);
          const done = copied === kind;
          const main = kind === "questions";
          return (
            <Button
              key={kind}
              id={`copy-${kind}`}
              type="button"
              variant="ghost"
              disabled={text === ""}
              onClick={() => copy(kind, label, text)}
              className={cn(
                "h-11 min-w-0 gap-2 rounded-xl px-4 text-sm font-semibold transition-all hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transform-none motion-reduce:transition-none",
                main
                  ? "w-full bg-primary text-white shadow-panel hover:bg-primary hover:text-white hover:shadow-lift xl:w-auto"
                  : "flex-1 bg-brand-soft text-primary hover:bg-brand-soft hover:text-primary xl:flex-none",
                done && "bg-confirmed text-white hover:bg-confirmed hover:text-white",
              )}
            >
              {done ? (
                <span className="inline-flex animate-pop items-center gap-2 motion-reduce:animate-none">
                  <Check aria-hidden="true" />
                  Copied
                </span>
              ) : (
                <>
                  <Copy aria-hidden="true" />
                  {label}
                </>
              )}
            </Button>
          );
        })}
      </div>

      {blocked && (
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
            onKeyDown={(event) => event.key === "Escape" && closeBlocked()}
            className="max-h-64 min-h-32 rounded-xl border-input bg-[#fcfdff] p-3 text-sm leading-6 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 md:text-sm"
          />
          <Button
            type="button"
            variant="ghost"
            onClick={closeBlocked}
            className="h-11 rounded-xl bg-brand-soft px-4 text-primary hover:bg-brand-soft hover:text-primary"
          >
            Close
          </Button>
        </div>
      )}
    </div>
  );
}
