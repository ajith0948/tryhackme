"use client";

import { ChevronDown, CornerDownRight, RotateCcw } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Point } from "@/contract";
import type { Segment } from "@/lib/highlight";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface MessagePanelProps {
  original: string;
  segments: Segment[];
  /** Where each of the client's messages starts in `original` (turnStarts). The first is 0. */
  starts: number[];
  /** On a phone, the message shows 3 lines until this is true. */
  expanded: boolean;
  /** The highlight that should flash, if any. */
  flashPointId: string | null;
  onToggleExpanded(): void;
  onHighlightClick(point: Point): void;
  onStartAgain(): void;
  /** The reply box, shown between the message and Start again. */
  reply?: ReactNode;
  /** Shown in place of the Start again button while asking "Your edits will be lost". */
  confirm?: ReactNode;
  className?: string;
}

/** One piece of a message, with a key that stays the same between renders. */
interface Piece {
  key: string;
  segment: Segment;
}

/**
 * Cuts the segments into one list per message. A highlight belongs whole to the message where it starts, so no
 * highlight is ever cut or shown twice. The blank line between two messages is trimmed away.
 */
export function splitByTurn(segments: Segment[], starts: number[]): Piece[][] {
  const turns: Piece[][] = starts.map(() => []);
  if (turns.length === 0) turns.push([]);
  let turn = 0;
  let at = 0;
  const turnAt = (offset: number) => {
    while (turn + 1 < starts.length && starts[turn + 1] <= offset) turn++;
    return turn;
  };

  segments.forEach((segment, index) => {
    const end = at + segment.text.length;
    if (segment.point !== null) {
      turns[turnAt(at)].push({ key: `${index}`, segment });
    } else {
      let from = at;
      while (from < end) {
        const current = turnAt(from);
        const stop = current + 1 < starts.length ? Math.min(end, starts[current + 1]) : end;
        turns[current].push({ key: `${index}-${from}`, segment: { text: segment.text.slice(from - at, stop - at), point: null } });
        from = stop;
      }
    }
    at = end;
  });

  return turns.map((pieces) => {
    const trimmed = [...pieces];
    const first = trimmed[0];
    if (first?.segment.point === null) trimmed[0] = { ...first, segment: { text: first.segment.text.trimStart(), point: null } };
    const last = trimmed.at(-1);
    if (last?.segment.point === null) {
      trimmed[trimmed.length - 1] = { ...last, segment: { text: last.segment.text.trimEnd(), point: null } };
    }
    return trimmed.filter((piece) => piece.segment.text !== "");
  });
}

export function MessagePanel({
  original,
  segments,
  starts,
  expanded,
  flashPointId,
  onToggleExpanded,
  onHighlightClick,
  onStartAgain,
  reply = null,
  confirm = null,
  className,
}: MessagePanelProps) {
  const turns = useMemo(() => splitByTurn(segments, starts), [segments, starts]);
  const replies = turns.length - 1;
  // Three lines hold about 80 characters on the smallest phone. Showing the button too often is harmless;
  // hiding text with no way to open it is not.
  const canCollapse = replies > 0 || original.length > 60 || original.split("\n").length > 3;
  const collapsed = canCollapse && !expanded;
  const box = useRef<HTMLDivElement>(null);
  const newestReply = useRef<HTMLHeadingElement>(null);

  // Like a chat app, open at the newest message: on a laptop the box scrolls so the latest reply is at its top.
  // (On a phone the box does not scroll, so nothing moves.)
  useEffect(() => {
    const scroller = box.current;
    const label = newestReply.current;
    if (!scroller || !label) return;
    scroller.scrollTop += label.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
  }, [replies]);

  function activateOnKey(event: KeyboardEvent, point: Point) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onHighlightClick(point);
  }

  // A keyboard user who tabs into a hidden part of the message gets the whole message, not a half-scrolled box.
  function openOnKeyboardFocus(event: FocusEvent<HTMLDivElement>) {
    if (collapsed && event.target.matches(":focus-visible")) onToggleExpanded();
  }

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-col p-5 sm:p-6 lg:flex-1 lg:overflow-y-auto", className)}>
      <div ref={box} className="min-h-0 min-w-0 rounded-xl border bg-panel/70 p-4 lg:min-h-24 lg:overflow-y-auto">
        <div
          onFocus={openOnKeyboardFocus}
          className={cn("relative space-y-4", collapsed && "max-lg:max-h-24 max-lg:overflow-hidden")}
        >
          {turns.map((pieces, turn) =>
            pieces.length === 0 ? null : (
              <div key={turn} className={cn(turn > 0 && "border-t border-dashed border-[#cfd8e6] pt-4")}>
                {turn > 0 && (
                  <h3 ref={turn === replies ? newestReply : undefined} className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <CornerDownRight aria-hidden="true" className="size-4 shrink-0" />
                    {replies === 1 ? "Client's reply" : `Client's reply ${turn}`}
                  </h3>
                )}
                <p className={cn("text-base leading-8 break-words whitespace-pre-wrap text-ink", turn > 0 && "mt-1")}>
                  {pieces.map(({ key, segment }) => {
                    const point = segment.point;
                    if (point === null) return <Fragment key={key}>{segment.text}</Fragment>;
                    const style = LABELS[point.label];
                    return (
                      <mark
                        key={key}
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
            ),
          )}
          {collapsed && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-[#f5f8fc] to-transparent lg:hidden"
            />
          )}
        </div>
      </div>
      {canCollapse && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={expanded}
          onClick={onToggleExpanded}
          className="mt-2 min-h-11 shrink-0 gap-1.5 self-start rounded-xl px-3 text-sm text-primary hover:bg-brand-soft lg:hidden"
        >
          {expanded ? "Show less" : "Show all"}
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
        </Button>
      )}
      {reply !== null && <div className="mt-4 shrink-0">{reply}</div>}
      {confirm ? (
        <div className="mt-4 shrink-0">{confirm}</div>
      ) : (
        <Button
          id="start-again-button"
          type="button"
          variant="outline"
          onClick={onStartAgain}
          className="mt-4 min-h-11 shrink-0 gap-2 self-start rounded-xl px-4 text-sm transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          Start again
        </Button>
      )}
    </div>
  );
}
