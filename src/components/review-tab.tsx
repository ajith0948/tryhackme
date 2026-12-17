"use client";

import { CircleCheck, MessageSquareQuote } from "lucide-react";
import type { Label, Point, Proposal } from "@/contract";
import { CATEGORY_LABEL, exclusionPrefix } from "@/lib/highlight";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface ReviewTabProps {
  points: Point[];
  /** Points whose quote is highlighted in the message. Overlapping quotes lose theirs. */
  highlightedIds: ReadonlySet<string>;
  /** Unclear points a later message from the client answered (answeredLater). */
  answeredIds?: ReadonlySet<string>;
  flashPointId: string | null;
  onQuoteClick(point: Point): void;
  /** Round 3, pasted chats: what the user (the freelancer) suggested. Never facts. */
  proposals?: Proposal[];
}

const GROUPS: Label[] = ["confirmed", "unclear", "missing"];
const NONE: ReadonlySet<string> = new Set();

/** The bar beside a quote, in the label's colour. */
const BAR: Record<Label, string> = {
  confirmed: "border-l-confirmed",
  unclear: "border-l-unclear",
  missing: "border-l-missing",
};

export function ReviewTab({
  points,
  highlightedIds,
  answeredIds = NONE,
  flashPointId,
  onQuoteClick,
  proposals = [],
}: ReviewTabProps) {
  return (
    <div className="space-y-7 pt-1">
      {GROUPS.map((label) => {
        const group = points.filter((point) => point.label === label);
        if (group.length === 0) return null;
        // The points still open come first; the ones the reply answered follow, quieter.
        const ordered = [...group.filter((point) => !answeredIds.has(point.id)), ...group.filter((point) => answeredIds.has(point.id))];
        const { word, icon: Icon, text, chip } = LABELS[label];
        return (
          <section key={label} aria-labelledby={`group-${label}`} className="space-y-3">
            <h3 id={`group-${label}`} className={cn("flex items-center gap-2 text-base font-semibold", text)}>
              <Icon aria-hidden="true" className="size-5" />
              {word}
              <span aria-hidden="true" className={cn("rounded-xl px-2.5 py-0.5 text-sm font-semibold tabular-nums", chip)}>
                {group.length}
              </span>
            </h3>
            <ul className="space-y-3">
              {ordered.map((point, index) => (
                <PointCard
                  key={point.id}
                  point={point}
                  index={index}
                  highlighted={highlightedIds.has(point.id)}
                  answered={answeredIds.has(point.id)}
                  flashing={flashPointId === point.id}
                  onQuoteClick={onQuoteClick}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {proposals.length > 0 && <YouProposed proposals={proposals} />}
    </div>
  );
}

/** Round 3: the user's own suggestions in a pasted chat. Shown apart, because only the client's words are facts. */
function YouProposed({ proposals }: { proposals: Proposal[] }) {
  const open = proposals.filter((p) => !p.settled).length;
  return (
    <section aria-labelledby="group-proposed" className="space-y-3">
      <h3 id="group-proposed" className="flex items-center gap-2 text-base font-semibold text-ink">
        <MessageSquareQuote aria-hidden="true" className="size-5 text-brand" />
        You proposed
        <span aria-hidden="true" className="rounded-xl bg-brand-soft px-2.5 py-0.5 text-sm font-semibold tabular-nums text-primary">
          {proposals.length}
        </span>
      </h3>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Your own words in the chat. They never count as agreed. {open > 0 ? "The questions ask the client to confirm the ones still open." : "The client's own words settled each of these."}
      </p>
      <ul className="space-y-3">
        {proposals.map((p) => (
          <li key={p.id} className="rounded-xl border border-dashed bg-card p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h4 className="min-w-0 text-base font-semibold break-words text-ink">{p.title}</h4>
              <span
                className={cn(
                  "rounded-xl px-2.5 py-0.5 text-sm font-semibold",
                  p.settled ? "bg-confirmed-bg text-confirmed" : "bg-unclear-bg text-unclear",
                )}
              >
                {p.settled ? "Client confirmed this topic" : "Not confirmed by the client"}
              </span>
            </div>
            <p className="mt-2 rounded-lg border-l-4 border-l-brand bg-panel/70 px-3 py-2 text-sm leading-relaxed break-words text-ink">
              “{p.quote.text}”
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PointCardProps {
  point: Point;
  index: number;
  highlighted: boolean;
  /** An Unclear point the client's reply answered: tagged, and a little quieter. */
  answered: boolean;
  flashing: boolean;
  onQuoteClick(point: Point): void;
}

function PointCard({ point, index, highlighted, answered, flashing, onQuoteClick }: PointCardProps) {
  const quote = point.quote === null ? null : `“${point.quote.text}”`;
  const { icon: Icon, chip } = LABELS[point.label];
  const quoteClasses = cn("block min-w-0 rounded-lg border-l-4 bg-panel/70 px-3 py-2 text-left text-sm leading-relaxed break-words text-ink", BAR[point.label]);
  return (
    <li
      id={`point-${point.id}`}
      tabIndex={-1}
      className={cn(
        "rounded-xl border bg-card p-3.5 shadow-sm outline-none transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-4",
        answered && "border-dashed bg-panel/40 shadow-none",
        flashing && "animate-flash",
      )}
    >
      <div
        style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
        className="flex animate-fade-up gap-3 motion-reduce:animate-none"
      >
      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl", answered ? "bg-missing-bg text-missing" : chip)}>
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="min-w-0 text-base font-semibold break-words text-ink">
            {exclusionPrefix(point)}
            {point.title}
          </h4>
          <span className="rounded-xl bg-panel px-2.5 py-0.5 text-sm text-muted-foreground">{CATEGORY_LABEL[point.category]}</span>
          {answered && (
            <span className="inline-flex items-center gap-1 rounded-xl bg-confirmed-bg px-2.5 py-0.5 text-sm font-semibold text-confirmed">
              <CircleCheck aria-hidden="true" className="size-3.5 shrink-0" />
              Answered in the reply
            </span>
          )}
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
        {/* The old reason ("No exact date given.") would say the opposite of the tag, so an answered point drops it. */}
        <p className="text-sm leading-relaxed text-muted-foreground">
          {answered ? "The client answered this in their reply." : point.reason}
        </p>
      </div>
      </div>
    </li>
  );
}
