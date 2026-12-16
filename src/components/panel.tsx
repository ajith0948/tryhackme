import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PanelProps {
  /** Id of the heading, so the section can be named for screen readers. */
  id: string;
  icon: LucideIcon;
  tone: "blue" | "green";
  title: string;
  subtitle: string;
  /** Optional small label on the right. Not used any more; left out for a calm page. */
  step?: string;
  className?: string;
  children: ReactNode;
}

/** A white card with a header: an icon tile, a title, a line under it and a small step label. */
export function Panel({ id, icon: Icon, tone, title, subtitle, step, className, children }: PanelProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0 animate-fade-up overflow-clip rounded-2xl border bg-card shadow-panel", className)}
    >
      <div className="flex items-center gap-3 border-b px-5 py-5 sm:px-6">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            tone === "blue" ? "bg-brand-soft text-brand" : "bg-confirmed-bg text-confirmed",
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-base leading-tight font-semibold text-ink">
            {title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {step && (
          <span aria-hidden="true" className="ml-auto hidden shrink-0 text-sm font-bold tracking-[0.1em] whitespace-nowrap text-[#8c99ad] xl:block">
            {step}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
