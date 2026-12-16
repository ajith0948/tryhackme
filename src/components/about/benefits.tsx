import { CircleCheck, Eye, Laptop, Quote, Send, UsersRound, Building2, type LucideIcon } from "lucide-react";

/** Section 3 (four cards) and section 4 (three tiles). Words from docs/ABOUT-PAGE.md. */
const HELP_HEADING = "How it helps";
const HELP: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Eye,
    title: "No more guessing",
    text: "See what is agreed and what is not before you give a price or a date.",
  },
  {
    icon: Quote,
    title: "Proof for every point",
    text: "Each Confirmed and Unclear point shows the client's exact words, so nobody argues about who said what.",
  },
  {
    icon: Send,
    title: "Questions ready to send",
    text: "Copy them, send them, and paste the reply back. BriefReady tells you what was answered.",
  },
  {
    icon: CircleCheck,
    title: "Know when to start",
    text: "When nothing is left to ask, it says so: You're good to go.",
  },
];

const WHO_HEADING = "Who it is for";
const WHO: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Laptop, title: "Freelancers", text: "Quote the right price the first time." },
  { icon: UsersRound, title: "Small teams", text: "Everyone works from the same brief." },
  { icon: Building2, title: "Clients", text: "Answer a few clear questions instead of ten long calls." },
];

// Pale brand icon chip. Blue text on this background is 4.5:1 or more.
const CHIP = "grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-primary";

export function Benefits() {
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <section aria-labelledby="help-title" className="min-w-0 motion-safe:animate-fade-up">
        <h2 id="help-title" className="text-2xl font-bold tracking-[-0.02em] text-ink">
          {HELP_HEADING}
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {HELP.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-panel">
              <span className={CHIP}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="who-title" className="min-w-0 motion-safe:animate-fade-up">
        <h2 id="who-title" className="text-2xl font-bold tracking-[-0.02em] text-ink">
          {WHO_HEADING}
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">
          {WHO.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-panel">
              <span className={CHIP}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
