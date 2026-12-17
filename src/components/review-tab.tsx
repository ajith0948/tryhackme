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
            <h3 id={`group-${label}`} className={cn("flex items-center gap-2 text-[0.95rem] font-medium tracking-[-0.015em]", text)}>
              <Icon aria-hidden="true" className="size-[18px]" />
              {word}
              <span aria-hidden="true" className={cn("rounded-md px-1.5 font-mono text-xs leading-5", chip)}>
                {group.length}
              </span>
            </h3>
            <ul className="divide-y divide-hairline overflow-clip rounded-xl bg-card shadow-panel">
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
      <h3 id="group-proposed" className="flex items-center gap-2 text-[0.95rem] font-medium tracking-[-0.015em] text-ink">
        <MessageSquareQuote aria-hidden="true" className="size-[18px] text-brand" />
        You proposed
        <span aria-hidden="true" className="rounded-md bg-teal-wash px-1.5 font-mono text-xs leading-5 text-brand">
          {proposals.length}
        </span>
      </h3>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Your own words in the chat. They never count as agreed. {open > 0 ? "The questions ask the client to confirm the ones still open." : "The client's own words settled each of these."}
      </p>
      <ul className="divide-y divide-hairline overflow-clip rounded-xl border border-dashed border-input/50 bg-card">
        {proposals.map((p) => (
          <li key={p.id} className="px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h4 className="min-w-0 text-[0.95rem] font-medium tracking-[-0.01em] break-words text-ink">{p.title}</h4>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs font-medium",
                  p.settled ? "bg-confirmed-bg text-confirmed" : "bg-unclear-bg text-unclear",
                )}
              >
                {p.settled ? "Client confirmed this topic" : "Not confirmed by the client"}
              </span>
            </div>
            <p className="mt-1.5 -indent-[0.4em] text-[15px] leading-relaxed break-words text-ink">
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
  // Typeset as a quote, with the opening mark hanging in the margin: the client's words are the evidence.
  const quoteClasses = "block min-w-0 -indent-[0.4em] text-left text-[15px] leading-relaxed break-words text-ink";
  return (
    <li
      id={`point-${point.id}`}
      tabIndex={-1}
      className={cn(
        "px-4 py-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none sm:px-5",
        answered && "bg-paper",
        flashing && "animate-flash",
      )}
    >
      <div
        style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
        className="flex animate-fade-up gap-3 motion-reduce:animate-none"
      >
      <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", answered ? "bg-missing-bg text-missing" : chip)}>
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="min-w-0 text-[0.95rem] font-medium tracking-[-0.01em] break-words text-ink">
            {exclusionPrefix(point)}
            {point.title}
          </h4>
          <span className="font-mono text-xs text-muted-foreground">{CATEGORY_LABEL[point.category]}</span>
          {answered && (
            <span className="inline-flex items-center gap-1 rounded-md bg-confirmed-bg px-2 py-0.5 text-xs font-medium text-confirmed">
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
              className={cn(quoteClasses, "-mx-2 min-h-11 w-[calc(100%+1rem)] cursor-pointer rounded-md px-2 py-1.5 outline-none transition-colors hover:bg-teal-wash focus-visible:ring-2 focus-visible:ring-ring")}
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
