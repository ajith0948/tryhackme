"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { briefText, checklistText, questionsText } from "@/lib/copy-text";
import type { Draft } from "@/lib/draft";

type Kind = "questions" | "brief" | "checklist";

const BUTTONS: { kind: Kind; label: string; build(draft: Draft): string }[] = [
  { kind: "questions", label: "Copy questions", build: questionsText },
  { kind: "brief", label: "Copy brief", build: briefText },
  { kind: "checklist", label: "Copy checklist", build: checklistText },
];

const COPIED_FOR_MS = 2000;

/** The three copy buttons, visible on every tab. */
export function CopyBar({ draft }: { draft: Draft }) {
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
          const text = build(draft);
          const done = copied === kind;
          return (
            <Button
              key={kind}
              id={`copy-${kind}`}
              type="button"
              variant={kind === "questions" ? "default" : "outline"}
              disabled={text === ""}
              onClick={() => copy(kind, label, text)}
              className="h-11 gap-2 px-4 text-sm"
            >
              {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {done ? "Copied" : label}
            </Button>
          );
        })}
      </div>

      {blocked && (
        <div className="space-y-2 rounded-lg border border-destructive p-3">
          <p role="alert">Copying is blocked here. Select the text below and copy it.</p>
          <Textarea
            autoFocus
            readOnly
            value={blocked.text}
            aria-label={`${blocked.label}: text to copy`}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => event.key === "Escape" && closeBlocked()}
            className="max-h-64 min-h-32 bg-background md:text-sm"
          />
          <Button type="button" variant="outline" onClick={closeBlocked} className="h-11 px-4">
            Close
          </Button>
        </div>
      )}
    </div>
  );
}
