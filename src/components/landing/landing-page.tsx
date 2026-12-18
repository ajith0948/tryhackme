import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WhoFor } from "@/components/about/benefits";
import { OPEN_APP_LABEL, Opening } from "@/components/about/opening";
import { YourWords } from "@/components/about/your-words";
import { Brand } from "@/components/brand";
import { FeatureTour } from "./feature-tour";
import { ProductDemo } from "./product-demo";
import { SiteHeader } from "./site-header";

const PRIMARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-6 text-sm font-medium text-ink outline-none transition-colors hover:bg-paper focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/**
 * The home page at /, for everyone. A visitor is asked to sign up or try it as a guest; a logged-in person gets
 * "Open the app" instead. The demo and the feature tour are the only parts that run in the browser.
 */
export function LandingPage({ loggedIn = false }: { loggedIn?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader loggedIn={loggedIn} />

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="pt-14 lg:pt-24">
            <Opening loggedIn={loggedIn} />
          </div>

          <section id="how" aria-labelledby="how-title" className="mt-12 scroll-mt-24 lg:mt-16">
            <h2 id="how-title" className="sr-only">
              How it works
            </h2>
            <ProductDemo />
          </section>

          <div className="space-y-24 py-24 lg:space-y-32 lg:py-32">
            <FeatureTour />
            <WhoFor />
            <YourWords />

            <section aria-labelledby="band-title" className="rounded-2xl bg-ink p-8 text-white sm:p-12">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 id="band-title" className="text-3xl font-medium tracking-[-0.035em]">
                    {loggedIn ? "Got a new message from a client?" : "Ready for a clearer brief?"}
                  </h2>
                  <p className="mt-2 text-base text-white/70">
                    {loggedIn ? "Paste it in and see what is still open." : "Make a free account and paste your first message."}
                  </p>
                </div>
                <Link href={loggedIn ? "/app" : "/signup"} className={PRIMARY}>
                  {loggedIn ? OPEN_APP_LABEL : "Create your free account"} <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            </section>
          </div>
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
