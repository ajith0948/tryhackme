import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** The hero text on the landing page. Words from the About page. */
const LABEL = "THE IDEA BEHIND IT";
const TITLE_FIRST = "Better briefs.";
const TITLE_SECOND = "Better beginnings";
const TEXT =
  "Clients write one line and expect a finished plan. BriefReady turns that line into a brief you can both agree on, and shows exactly what to ask next.";
const START_LABEL = "Get started free";
const HOW_LABEL = "See how it works";
const GUEST_LABEL = "Try it now, no sign-up";

// Same button look as the rest of the site. Touch target is 44px tall.
const PRIMARY =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold whitespace-nowrap text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all motion-safe:hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const QUIET =
  "flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export function Opening() {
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
        <Link href="/signup" className={PRIMARY}>
          {START_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Link href="/app" className={QUIET}>
          {GUEST_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Or{" "}
        <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">
          use the demo account
        </Link>{" "}
        (its login is on the login page).{" "}
        <Link href="#how" className="font-semibold text-primary underline-offset-2 hover:underline">
          {HOW_LABEL}
        </Link>
      </p>
    </div>
  );
}
