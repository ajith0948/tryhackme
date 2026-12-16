import { Building2, CircleCheck, Eye, FileText, Laptop, Quote, Save, Send, UsersRound, type LucideIcon } from "lucide-react";

/** "What you get" (six cards) and "Who it is for" (three tiles). Words from the About page. */
const FEATURES_HEADING = "What you get";
const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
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
  {
    icon: FileText,
    title: "An editable brief",
    text: "A brief and a checklist you can edit, copy and send.",
  },
  {
    icon: Save,
    title: "Your chats, saved",
    text: "Every project keeps its own chat. Saved to your account, encrypted.",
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

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 min-w-0">
      <h2 id="features-title" className="text-3xl font-bold tracking-[-0.03em] text-ink">
        {FEATURES_HEADING}
      </h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex min-w-0 flex-col rounded-2xl border bg-card p-6 shadow-panel">
            <span className={CHIP}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WhoFor() {
  return (
    <section id="who" aria-labelledby="who-title" className="scroll-mt-20 min-w-0">
      <h2 id="who-title" className="text-3xl font-bold tracking-[-0.03em] text-ink">
        {WHO_HEADING}
      </h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {WHO.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex min-w-0 flex-col rounded-2xl border bg-card p-6 shadow-panel">
            <span className={CHIP}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
