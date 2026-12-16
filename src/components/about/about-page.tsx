import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Architecture } from "./architecture";
import { Benefits } from "./benefits";
import { Example } from "./example";
import { Opening } from "./opening";
import { TechTable } from "./tech-table";
import { YourWords } from "./your-words";

/** The login card's box, so "Log in" anywhere in the app can bring it into view. */
export const LOGIN_CARD_ID = "login-card";

export interface AboutPageProps {
  /** The finished login card. The page only places it. */
  loginCard: ReactNode;
  accountsOn: boolean;
  redisOn: boolean;
  onStart(): void;
  onHow(): void;
}

/** Same button look as info-page.tsx. */
const PRIMARY =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold whitespace-nowrap text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all motion-safe:hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * The About page. Laptop (xl, 1280px and up): the login card on the left, sticky only when the window is at least
 * 820px tall, and sections 1 to 4 on the right.
 * Sections 5 to 7 run full width below. Smaller screens: one column in this order: 1, the login card, then the rest.
 */
export function AboutPage({ loginCard, accountsOn, redisOn, onStart, onHow }: AboutPageProps) {
  return (
    <div className="grid gap-x-8 gap-y-10 xl:grid-cols-[400px_minmax(0,1fr)]">
      <div className="min-w-0 xl:col-start-2 xl:row-start-1">
        <Opening onStart={onStart} onHow={onHow} />
      </div>

      {/* The wrapper is as tall as sections 1 to 4, so the sticky card stops there and never slides over the diagram. */}
      <div className="min-w-0 xl:col-start-1 xl:row-span-3 xl:row-start-1">
        <section
          id={LOGIN_CARD_ID}
          aria-label="Your account"
          tabIndex={-1}
          className="scroll-mt-5 rounded-2xl outline-none focus:ring-2 focus:ring-ring xl:scroll-mt-14 xl:[@media(min-height:820px)]:sticky xl:[@media(min-height:820px)]:top-8"
        >
          {loginCard}
        </section>
      </div>

      <div className="min-w-0 xl:col-start-2 xl:row-start-2">
        <Example />
      </div>

      <div className="min-w-0 xl:col-start-2 xl:row-start-3">
        <Benefits />
      </div>

      <div className="min-w-0 xl:col-span-2">
        <Architecture accountsOn={accountsOn} redisOn={redisOn} />
      </div>

      <div className="min-w-0 xl:col-span-2">
        <TechTable accountsOn={accountsOn} redisOn={redisOn} />
      </div>

      <div className="min-w-0 xl:col-span-2">
        <YourWords />
      </div>

      <StartBand onStart={onStart} />
    </div>
  );
}

function StartBand({ onStart }: { onStart(): void }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-2xl bg-brand-soft p-6 sm:flex-row sm:items-center sm:justify-between xl:col-span-2">
      <div>
        <h2 className="text-lg font-semibold text-ink">Ready for a clearer start?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Paste a message and see for yourself.</p>
      </div>
      <button type="button" onClick={onStart} className={PRIMARY}>
        Try it now <ArrowRight aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
