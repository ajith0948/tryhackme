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
export const OPEN_APP_LABEL = "Open the app";

// Same button look as the rest of the site. Touch target is 44px tall.
const PRIMARY =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium whitespace-nowrap text-primary-foreground outline-none transition-colors hover:bg-ink-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-auto";
const QUIET =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-ink outline-none ring-1 ring-hairline ring-inset hover:bg-card focus-visible:ring-2 focus-visible:ring-ring sm:w-auto";
const LINK = "font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink";

/** Logged in: one button into the app. A visitor: sign up, or try it as a guest. */
export function Opening({ loggedIn = false }: { loggedIn?: boolean }) {
  return (
    <div className="grid min-w-0 gap-8 motion-safe:animate-fade-up lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
      <h1 className="text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.02] font-medium tracking-[-0.04em] text-ink">
        {TITLE_FIRST}
        <br />
        {TITLE_SECOND}
        <span className="text-brand">.</span>
      </h1>
      <div className="min-w-0 lg:pb-2">
        <p className="max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">{TEXT}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {loggedIn ? (
            <Link href="/app" className={PRIMARY}>
              {OPEN_APP_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <>
              <Link href="/signup" className={PRIMARY}>
                {START_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link href="/app" className={QUIET}>
                {GUEST_LABEL} <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </>
          )}
        </div>
        {loggedIn ? (
          <p className="mt-3 text-sm text-muted-foreground">
            You&apos;re logged in. Your chats are waiting in the app.{" "}
            <Link href="#how" className={LINK}>
              {HOW_LABEL}
            </Link>
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Or{" "}
            <Link href="/login" className={LINK}>
              use the demo account
            </Link>{" "}
            (its login is on the login page).{" "}
            <Link href="#how" className={LINK}>
              {HOW_LABEL}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
