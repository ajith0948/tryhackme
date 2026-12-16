import { ArrowRight } from "lucide-react";

/** Section 1: the first thing on the page. Words from docs/ABOUT-PAGE.md. */
const LABEL = "THE IDEA BEHIND IT";
const TITLE_FIRST = "Better briefs.";
const TITLE_SECOND = "Better beginnings";
const TEXT =
  "Clients write one line and expect a finished plan. BriefReady turns that line into a brief you can both agree on, and shows exactly what to ask next.";
const START_LABEL = "Try it now";
const HOW_LABEL = "See how it works";

// Same button look as info-page.tsx. Touch target is 44px tall.
const PRIMARY =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all motion-safe:hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const QUIET =
  "flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

interface OpeningProps {
  onStart(): void;
  onHow(): void;
}

export function Opening({ onStart, onHow }: OpeningProps) {
  return (
    <div className="min-w-0 motion-safe:animate-fade-up">
      <p className="flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-[#5d7299]">
        <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
        {LABEL}
      </p>
      <h1 className="mt-4 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.1] font-bold tracking-[-0.04em] text-ink">
        {TITLE_FIRST}
        <br />
        {TITLE_SECOND}
        <span className="text-brand">.</span>
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{TEXT}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onStart} className={PRIMARY}>
          {START_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </button>
        <button type="button" onClick={onHow} className={QUIET}>
          {HOW_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
