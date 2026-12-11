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

/** The bar beside a quote, in the label's colour. */
const BAR: Record<Label, string> = {
  confirmed: "border-l-confirmed",
  unclear: "border-l-unclear",
  missing: "border-l-missing",
};

export function ReviewTab({ points, highlightedIds, flashPointId, onQuoteClick }: ReviewTabProps) {
  return (
    <div className="space-y-7 pt-1">
      {GROUPS.map((label) => {
        const group = points.filter((point) => point.label === label);
        if (group.length === 0) return null;
        const { word, icon: Icon, text, chip } = LABELS[label];
        return (
          <section key={label} aria-labelledby={`group-${label}`} className="space-y-3">
            <h3 id={`group-${label}`} className={cn("flex items-center gap-2 text-base font-semibold", text)}>
              <Icon aria-hidden="true" className="size-5" />
              {word}
              <span aria-hidden="true" className={cn("rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums", chip)}>
                {group.length}
              </span>
            </h3>
            <ul className="space-y-3">
              {group.map((point, index) => (
                <PointCard
                  key={point.id}
                  point={point}
                  index={index}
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
  index: number;
  highlighted: boolean;
  flashing: boolean;
  onQuoteClick(point: Point): void;
}

function PointCard({ point, index, highlighted, flashing, onQuoteClick }: PointCardProps) {
  const quote = point.quote === null ? null : `“${point.quote.text}”`;
  const { icon: Icon, chip } = LABELS[point.label];
  const quoteClasses = cn("block min-w-0 rounded-lg border-l-4 bg-panel/70 px-3 py-2 text-left text-sm leading-relaxed break-words text-ink", BAR[point.label]);
  return (
    <li
      id={`point-${point.id}`}
      tabIndex={-1}
      className={cn(
        "rounded-xl border bg-card p-3.5 shadow-sm outline-none transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-4",
        flashing && "animate-flash",
      )}
    >
      <div
        style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
        className="flex animate-fade-up gap-3 motion-reduce:animate-none"
      >
      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl", chip)}>
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="min-w-0 text-base font-semibold break-words text-ink">
            {exclusionPrefix(point)}
            {point.title}
          </h4>
          <span className="rounded-full bg-panel px-2.5 py-0.5 text-sm text-muted-foreground">{CATEGORY_LABEL[point.category]}</span>
        </div>
        {quote !== null &&
          (highlighted ? (
            <button
              type="button"
              onClick={() => onQuoteClick(point)}
              className={cn(quoteClasses, "min-h-11 w-full cursor-pointer outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring")}
            >
              {quote}
            </button>
          ) : (
            <p className={quoteClasses}>{quote}</p>
          ))}
        <p className="text-sm leading-relaxed text-muted-foreground">{point.reason}</p>
      </div>
      </div>
    </li>
  );
}
