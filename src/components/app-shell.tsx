"use client";

import { ArrowUpRight, HelpCircle, Lightbulb, MessageSquareText, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Brand } from "@/components/brand";
import { InfoPage } from "@/components/info-page";
import { ReviewApp } from "@/components/review-app";
import { cn } from "@/lib/utils";

export type PageId = "workspace" | "how" | "about";

const NAV: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: "workspace", label: "Review a message", icon: MessageSquareText },
  { id: "how", label: "How it works", icon: Lightbulb },
  { id: "about", label: "About BriefReady", icon: HelpCircle },
];

/** The sidebar, the mobile menu and the three pages. The review page stays mounted, so nothing typed is lost. */
export function AppShell() {
  const [page, setPage] = useState<PageId>("workspace");
  const main = useRef<HTMLElement>(null);

  function go(next: PageId) {
    setPage(next);
    window.scrollTo({ top: 0 });
    // Move keyboard and screen reader users to the new page.
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r bg-card px-4 pt-8 pb-5 md:flex">
        <Brand />
        <p className="mt-14 px-3 text-xs font-bold tracking-[0.14em] text-[#5d6c82]">MENU</p>
        <nav aria-label="Main" className="mt-3 flex flex-col gap-1.5">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? "page" : undefined}
              onClick={() => go(id)}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                page === id ? "bg-brand-soft font-semibold text-primary" : "text-muted-foreground hover:bg-panel hover:text-ink",
              )}
            >
              <Icon aria-hidden="true" className="size-[18px]" />
              {label}
            </button>
          ))}
        </nav>

        <div className="mt-auto mb-5 rounded-2xl border border-brand/15 bg-brand-soft/70 p-4">
          <span className="mb-3 grid size-8 place-items-center rounded-lg bg-white text-brand">
            <Sparkles aria-hidden="true" className="size-4" />
          </span>
          <p className="text-sm leading-snug font-semibold text-ink">Good work starts with a good brief.</p>
          <p className="mt-1.5 mb-3 text-sm leading-relaxed text-muted-foreground">
            Less guessing, more creating. Make every project a little clearer.
          </p>
          <button
            type="button"
            onClick={() => go("how")}
            className="flex min-h-11 items-center gap-1 rounded text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            See how it works <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-2.5 border-t pt-4">
          <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">B</span>
          <p className="text-sm leading-tight font-semibold text-ink">
            BriefReady
            <small className="block text-sm font-normal text-muted-foreground">Made for better projects</small>
          </p>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-col gap-3 border-b bg-card px-5 py-4 md:hidden">
          <Brand />
          <nav aria-label="Main" className="grid grid-cols-3 gap-2">
            {NAV.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? "page" : undefined}
                onClick={() => go(id)}
                className={cn(
                  "min-h-11 rounded-full px-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  page === id ? "bg-brand-soft text-primary" : "bg-panel text-muted-foreground",
                )}
              >
                {label === "Review a message" ? "Workspace" : label === "About BriefReady" ? "About" : label}
              </button>
            ))}
          </nav>
        </header>

        <main ref={main} tabIndex={-1} className="mx-auto w-full max-w-[1500px] px-5 py-8 outline-none md:px-[5%] md:py-14">
          <div hidden={page !== "workspace"}>
            <ReviewApp />
          </div>
          {page !== "workspace" && <InfoPage type={page} onStart={() => go("workspace")} onOther={go} />}
        </main>
      </div>
    </div>
  );
}
