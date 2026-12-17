"use client";

import { useEffect, useState } from "react";
import type { ReviewResult } from "@/contract";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { unclearWords } from "@/lib/verdict-words";

const ORDER = ["confirmed", "unclear", "missing"] as const;
const COUNT_MS = 700;

/** Counts from 0 up to `target` once, on mount. Shows the final number at once if the user prefers less motion. */
function useCountUp(target: number): number {
  const [calm] = useState(() => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (calm || target === 0) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      if (start === 0) start = now;
      const progress = Math.min((now - start) / COUNT_MS, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [calm, target]);

  return calm || target === 0 ? target : value;
}

interface CellProps {
  label: (typeof ORDER)[number];
  count: number;
  index: number;
  /** A short line under the word, e.g. "2 answered in the reply". */
  note?: string;
}

function Cell({ label, count, index, note }: CellProps) {
  const { word, icon: Icon } = LABELS[label];
  const shown = useCountUp(count);
  return (
    <li
      style={{ animationDelay: `${index * 80}ms` }}
      className="flex min-w-0 animate-fade-up flex-col gap-2 px-3.5 py-3.5 sm:px-5 sm:py-4"
    >
      <span className={cn("flex items-center gap-1.5 text-sm font-medium whitespace-nowrap", LABELS[label].text)}>
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {word}
      </span>
      <span aria-hidden="true" className="block text-[2rem] leading-none font-medium tracking-[-0.05em] text-ink tabular-nums sm:text-[2.4rem]">
        {shown}
      </span>
      {note && (
        <span aria-hidden="true" className="block text-sm leading-5 text-balance text-confirmed">
          {note}
        </span>
      )}
    </li>
  );
}

interface SummaryLineProps {
  summary: ReviewResult["summary"];
  /** Unclear points the client's reply answered (answeredLater). Said under the Unclear count when there are any. */
  answered?: number;
}

/** A dashboard strip: three cells, each with the label word and its icon over a big number. */
export function SummaryLine({ summary, answered = 0 }: SummaryLineProps) {
  const { confirmed, unclear, missing } = summary;
  return (
    <ul
      aria-label={`Summary: ${confirmed} confirmed, ${unclearWords(unclear, answered)}, ${missing} missing`}
      className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-xl bg-card shadow-panel"
    >
      {ORDER.map((label, index) => (
        <Cell
          key={label}
          label={label}
          count={summary[label]}
          index={index}
          note={label === "unclear" && answered > 0 ? `${answered} answered in the reply` : undefined}
        />
      ))}
    </ul>
  );
}
