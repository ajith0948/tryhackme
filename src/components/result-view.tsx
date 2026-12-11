"use client";

import { Button } from "@/components/ui/button";
import type { ReviewResult } from "@/contract";

interface ResultViewProps {
  result: ReviewResult;
  onStartAgain(): void;
  onRetry(): void;
}

export function ResultView({ result, onStartAgain, onRetry }: ResultViewProps) {
  const { confirmed, unclear, missing } = result.summary;

  return (
    <div className="space-y-4">
      {result.notice !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-unclear-bg px-4 py-3 text-sm">
          <p>{result.notice}</p>
          {result.mode === "quick" && (
            <Button type="button" variant="outline" onClick={onRetry} className="h-11 px-4">
              Try again
            </Button>
          )}
        </div>
      )}
      <p aria-live="polite">
        Confirmed {confirmed} · Unclear {unclear} · Missing {missing}
      </p>
      <Button type="button" variant="outline" onClick={onStartAgain} className="h-11 px-4">
        Start again
      </Button>
    </div>
  );
}
