import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** The hero text on the landing page. Words from the About page. */
const TITLE_FIRST = "Better briefs.";
const TITLE_SECOND = "Better beginnings";
const TEXT =
  "Clients write one line and expect a finished plan. BriefReady turns that line into a brief you can both agree on, and shows exactly what to ask next.";
const START_LABEL = "Get started free";
const HOW_LABEL = "See how it works";
const GUEST_LABEL = "Try it now, no sign-up";

// Same button look as the rest of the site. Touch target is 44px tall.
const PRIMARY =
  "flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium whitespace-nowrap text-primary-foreground outline-none transition-colors hover:bg-ink-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const QUIET =
  "flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium text-ink outline-none ring-1 ring-hairline ring-inset hover:bg-card focus-visible:ring-2 focus-visible:ring-ring";

export function Opening() {
  return (
    <div className="min-w-0 motion-safe:animate-fade-up">
      <h1 className="text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.1] font-medium tracking-[-0.04em] text-ink">
        {TITLE_FIRST}
        <br />
        {TITLE_SECOND}
        <span className="text-brand">.</span>
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{TEXT}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/signup" className={`${PRIMARY} w-full sm:w-auto`}>
          {START_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Link href="/app" className={`${QUIET} w-full justify-center sm:w-auto`}>
          {GUEST_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Or{" "}
        <Link href="/login" className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
          use the demo account
        </Link>{" "}
        (its login is on the login page).{" "}
        <Link href="#how" className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
          {HOW_LABEL}
        </Link>
      </p>
    </div>
  );
}
