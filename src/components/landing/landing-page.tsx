import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Example } from "@/components/about/example";
import { Features, WhoFor } from "@/components/about/benefits";
import { Opening } from "@/components/about/opening";
import { YourWords } from "@/components/about/your-words";
import { Brand } from "@/components/brand";
import { HowItWorks } from "./how-it-works";
import { SiteHeader } from "./site-header";

const PRIMARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-6 text-sm font-medium text-ink outline-none transition-colors hover:bg-paper focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/** The visitor's page at /. Only server parts, so it draws at once. */
export function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:px-6 lg:space-y-28 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <Opening />
            <div className="min-w-0 rounded-2xl bg-card p-4 shadow-lift sm:p-6">
              <Example />
            </div>
          </div>

          <Features />
          <HowItWorks />
          <WhoFor />

          <YourWords />

          <section aria-labelledby="band-title" className="rounded-2xl bg-ink p-8 text-white sm:p-12">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 id="band-title" className="text-3xl font-medium tracking-[-0.03em]">
                  Ready for a clearer brief?
                </h2>
                <p className="mt-2 text-base text-white/70">Make a free account and paste your first message.</p>
              </div>
              <Link href="/signup" className={PRIMARY}>
                Create your free account <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Brand />
          <p className="text-sm text-muted-foreground">Clearer conversations. Better projects.</p>
        </div>
      </footer>
    </div>
  );
}
