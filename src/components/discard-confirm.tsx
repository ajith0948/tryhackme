"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DiscardConfirmProps {
  /** What the user pressed, e.g. "Start again". */
  action: string;
  onConfirm(): void;
  onCancel(): void;
}

/** "Start again? Your edits will be lost." Asked only when the user has changed something. */
export function DiscardConfirm({ action, onConfirm, onCancel }: DiscardConfirmProps) {
  return (
    <div
      role="alert"
      className="animate-pop space-y-3 rounded-2xl border border-unclear/30 bg-unclear-bg p-4 text-sm shadow-panel motion-reduce:animate-none"
    >
      <p className="flex items-start gap-2.5 text-base leading-6 font-medium text-ink">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-unclear" />
        <span className="min-w-0 break-words">{action}? Your edits will be lost.</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onConfirm}
          className="h-11 rounded-xl border border-unclear/40 bg-white px-4 font-semibold text-unclear transition-transform hover:-translate-y-0.5 hover:bg-white hover:text-unclear motion-reduce:transform-none"
        >
          {action}
        </Button>
        <Button
          type="button"
          autoFocus
          onClick={onCancel}
          className="h-11 rounded-xl bg-primary px-4 font-semibold text-white transition-transform hover:-translate-y-0.5 hover:bg-primary focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transform-none"
        >
          Keep editing
        </Button>
      </div>
    </div>
  );
}
