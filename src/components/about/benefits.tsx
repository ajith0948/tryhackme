/** "What you get" (six cells on one sheet) and "Who it is for" (a ruled list). Words from the About page. */
const FEATURES_HEADING = "What you get";
const FEATURES: { title: string; text: string }[] = [
  {
    title: "No more guessing",
    text: "See what is agreed and what is not before you give a price or a date.",
  },
  {
    title: "Proof for every point",
    text: "Each Confirmed and Unclear point shows the client's exact words, so nobody argues about who said what.",
  },
  {
    title: "Questions ready to send",
    text: "Copy them, send them, and paste the reply back. BriefReady tells you what was answered.",
  },
  {
    title: "Know when to start",
    text: "When nothing is left to ask, it says so: You're good to go.",
  },
  {
    title: "An editable brief",
    text: "A brief and a checklist you can edit, copy and send.",
  },
  {
    title: "Your chats, saved",
    text: "Every project keeps its own chat. Saved to your account, encrypted.",
  },
];

const WHO_HEADING = "Who it is for";
const WHO: { title: string; text: string }[] = [
  { title: "Freelancers", text: "Quote the right price the first time." },
  { title: "Small teams", text: "Everyone works from the same brief." },
  { title: "Clients", text: "Answer a few clear questions instead of ten long calls." },
];

// One sheet split by hairlines, instead of a row of separate cards.
const GRID = "mt-8 grid gap-px overflow-hidden rounded-xl bg-hairline shadow-panel";
const CELL = "flex min-w-0 flex-col bg-card p-6";

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 min-w-0">
      <h2 id="features-title" className="text-3xl font-medium tracking-[-0.03em] text-ink">
        {FEATURES_HEADING}
      </h2>
      <ul className={`${GRID} sm:grid-cols-2 lg:grid-cols-3`}>
        {FEATURES.map(({ title, text }) => (
          <li key={title} className={CELL}>
            <h3 className="text-lg font-medium tracking-[-0.025em] text-ink">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WhoFor() {
  return (
    <section
      id="who"
      aria-labelledby="who-title"
      className="grid min-w-0 scroll-mt-20 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12"
    >
      <h2 id="who-title" className="text-3xl font-medium tracking-[-0.03em] text-ink">
        {WHO_HEADING}
      </h2>
      <ul className="divide-y divide-hairline border-y border-hairline">
        {WHO.map(({ title, text }) => (
          <li key={title} className="grid gap-1 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-6">
            <h3 className="text-lg font-medium tracking-[-0.025em] text-ink">{title}</h3>
            <p className="text-base leading-relaxed text-ink-soft">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
