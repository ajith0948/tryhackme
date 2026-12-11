"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Point } from "@/contract";
import type { Segment } from "@/lib/highlight";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface MessagePanelProps {
  original: string;
  segments: Segment[];
  /** On a phone, the message shows 3 lines until this is true. */
  expanded: boolean;
  /** The highlight that should flash, if any. */
  flashPointId: string | null;
  onToggleExpanded(): void;
  onHighlightClick(point: Point): void;
  onStartAgain(): void;
  /** Shown in place of the Start again button while asking "Your edits will be lost". */
  confirm?: ReactNode;
  className?: string;
}

export function MessagePanel({
  original,
  segments,
  expanded,
  flashPointId,
  onToggleExpanded,
  onHighlightClick,
  onStartAgain,
  confirm = null,
  className,
}: MessagePanelProps) {
  // Three lines hold about 80 characters on the smallest phone. Showing the button too often is harmless;
  // hiding text with no way to open it is not.
  const canCollapse = original.length > 60 || original.split("\n").length > 3;

  function activateOnKey(event: KeyboardEvent, point: Point) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onHighlightClick(point);
  }

  return (
    <section aria-labelledby="client-message" className={cn("rounded-xl bg-panel p-4 lg:flex lg:flex-col", className)}>
      <h2 id="client-message" className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        Client&apos;s message
      </h2>
      <div className="min-w-0 lg:overflow-y-auto">
        <p className={cn("leading-7 break-words whitespace-pre-wrap", !expanded && "max-lg:line-clamp-3")}>
          {segments.map((segment, index) => {
            const point = segment.point;
            if (point === null) return segment.text;
            const style = LABELS[point.label];
            return (
              <mark
                key={index}
                id={`highlight-${point.id}`}
                role="button"
                tabIndex={0}
                title={`${style.word}: ${point.title}. Show in the review.`}
                onClick={() => onHighlightClick(point)}
                onKeyDown={(event) => activateOnKey(event, point)}
                className={cn(
                  "cursor-pointer rounded-sm text-foreground underline decoration-2 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  style.mark,
                  flashPointId === point.id && "ring-2 ring-gold",
                )}
              >
                {segment.text}
              </mark>
            );
          })}
        </p>
      </div>
      {canCollapse && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={expanded}
          onClick={onToggleExpanded}
          className="mt-2 h-11 px-3 text-sm lg:hidden"
        >
          {expanded ? "Show less" : "Show all"}
        </Button>
      )}
      {confirm ? (
        <div className="mt-3">{confirm}</div>
      ) : (
        <Button
          id="start-again-button"
          type="button"
          variant="outline"
          onClick={onStartAgain}
          className="mt-3 h-11 self-start px-4"
        >
          Start again
        </Button>
      )}
    </section>
  );
}
