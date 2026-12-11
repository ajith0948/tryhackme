"use client";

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
    <div role="alert" className="space-y-2 rounded-lg border border-unclear bg-background p-3 text-sm">
      <p>{action}? Your edits will be lost.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onConfirm} className="h-11 px-4">
          {action}
        </Button>
        <Button type="button" autoFocus onClick={onCancel} className="h-11 px-4">
          Keep editing
        </Button>
      </div>
    </div>
  );
}
