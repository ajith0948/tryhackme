import { ClipboardCheck, FileText } from "lucide-react";
import { Panel } from "@/components/panel";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

const ORDER = ["confirmed", "unclear", "missing"] as const;
const MEANING = {
  confirmed: "The client wrote it, in words that are clear.",
  unclear: "The client wrote it, but it is vague.",
  missing: "The client never said it, so you ask.",
} as const;

/** The right card before a review: says what will appear here. */
export function EmptyResults() {
  return (
    <Panel
      id="results-title"
      icon={ClipboardCheck}
      tone="green"
      title="Your project review"
      subtitle="The important details, at a glance."
      step="02 / CLARITY"
      className="[animation-delay:120ms]"
    >
      <div className="flex min-h-96 flex-col items-center justify-center px-6 py-10 text-center">
        <span className="animate-float grid size-16 place-items-center rounded-2xl bg-brand-soft text-brand motion-reduce:animate-none">
          <FileText aria-hidden="true" className="size-7" />
        </span>
        <h3 className="mt-5 text-xl font-semibold text-ink">Ready when you are</h3>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Paste a message on the left, or try a sample. You will get every point sorted into three groups, each with the
          client&apos;s own words.
        </p>
        <ul className="mt-7 w-full max-w-sm space-y-2.5 text-left">
          {ORDER.map((label, index) => {
            const { word, icon: Icon, chip } = LABELS[label];
            return (
              <li
                key={label}
                style={{ animationDelay: `${250 + index * 110}ms` }}
                className="flex animate-fade-up items-center gap-3 rounded-xl border bg-card px-3 py-2.5"
              >
                <span className={cn("flex w-28 shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", chip)}>
                  <Icon aria-hidden="true" className="size-4" />
                  {word}
                </span>
                <span className="text-sm text-muted-foreground">{MEANING[label]}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}
