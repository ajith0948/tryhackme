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

/** A section on the page with a header row: a small icon, a title and a line beside it, and an optional step label. */
export function Panel({ id, icon: Icon, tone, title, subtitle, step, className, children }: PanelProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0 animate-fade-up", className)}
    >
      <div className="flex items-baseline gap-2.5 border-b border-hairline pb-3">
        <Icon aria-hidden="true" className={cn("size-4 shrink-0 translate-y-0.5", tone === "blue" ? "text-brand" : "text-confirmed")} />
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 id={id} className="text-[0.95rem] leading-tight font-medium tracking-[-0.02em] text-ink">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {step && (
          <span aria-hidden="true" className="ml-auto hidden shrink-0 font-mono text-xs whitespace-nowrap text-muted-foreground xl:block">
            {step}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
