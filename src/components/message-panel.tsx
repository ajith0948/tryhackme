"use client";

import { ChevronDown, RotateCcw } from "lucide-react";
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
    <div className={cn("flex min-h-0 min-w-0 flex-col p-5 sm:p-6 lg:flex-1", className)}>
      <div className="min-h-0 min-w-0 rounded-xl border bg-panel/70 p-4 lg:overflow-y-auto">
        <p className={cn("text-base leading-8 break-words whitespace-pre-wrap text-ink", !expanded && "max-lg:line-clamp-3")}>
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
                  "cursor-pointer rounded px-0.5 text-ink underline decoration-2 underline-offset-4 outline-none transition-[filter,box-shadow] duration-200 hover:brightness-90 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                  style.mark,
                  flashPointId === point.id && "animate-flash",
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
          className="mt-2 min-h-11 gap-1.5 self-start rounded-xl px-3 text-sm text-primary hover:bg-brand-soft lg:hidden"
        >
          {expanded ? "Show less" : "Show all"}
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
        </Button>
      )}
      {confirm ? (
        <div className="mt-4">{confirm}</div>
      ) : (
        <Button
          id="start-again-button"
          type="button"
          variant="outline"
          onClick={onStartAgain}
          className="mt-4 min-h-11 gap-2 self-start rounded-xl px-4 text-sm transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          Start again
        </Button>
      )}
    </div>
  );
}
