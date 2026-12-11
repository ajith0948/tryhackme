"use client";

import type { Label, Point } from "@/contract";
import { CATEGORY_LABEL, exclusionPrefix } from "@/lib/highlight";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface ReviewTabProps {
  points: Point[];
  /** Points whose quote is highlighted in the message. Overlapping quotes lose theirs. */
  highlightedIds: ReadonlySet<string>;
  flashPointId: string | null;
  onQuoteClick(point: Point): void;
}

const GROUPS: Label[] = ["confirmed", "unclear", "missing"];

export function ReviewTab({ points, highlightedIds, flashPointId, onQuoteClick }: ReviewTabProps) {
  return (
    <div className="space-y-6 pt-2">
      {GROUPS.map((label) => {
        const group = points.filter((point) => point.label === label);
        if (group.length === 0) return null;
        const { word, icon: Icon, text } = LABELS[label];
        return (
          <section key={label} aria-labelledby={`group-${label}`} className="space-y-3">
            <h3 id={`group-${label}`} className={cn("flex items-center gap-2 text-base font-semibold", text)}>
              <Icon aria-hidden="true" className="size-5" />
              {word}
            </h3>
            <ul className="space-y-3">
              {group.map((point) => (
                <PointCard
                  key={point.id}
                  point={point}
                  highlighted={highlightedIds.has(point.id)}
                  flashing={flashPointId === point.id}
                  onQuoteClick={onQuoteClick}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

interface PointCardProps {
  point: Point;
  highlighted: boolean;
  flashing: boolean;
  onQuoteClick(point: Point): void;
}

function PointCard({ point, highlighted, flashing, onQuoteClick }: PointCardProps) {
  const quote = point.quote === null ? null : `“${point.quote.text}”`;
  return (
    <li
      id={`point-${point.id}`}
      tabIndex={-1}
      className={cn(
        "space-y-1 rounded-lg border border-l-4 bg-card p-3 outline-none",
        LABELS[point.label].edge,
        flashing && "ring-2 ring-gold",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-medium break-words">
          {exclusionPrefix(point)}
          {point.title}
        </h4>
        <span className="rounded-full bg-missing-bg px-2 py-0.5 text-sm text-missing">{CATEGORY_LABEL[point.category]}</span>
      </div>
      {quote !== null &&
        (highlighted ? (
          <button
            type="button"
            onClick={() => onQuoteClick(point)}
            className="min-h-11 max-w-full text-left break-words underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-0"
          >
            {quote}
          </button>
        ) : (
          <p className="break-words">{quote}</p>
        ))}
      <p className="text-sm text-muted-foreground">{point.reason}</p>
    </li>
  );
}
