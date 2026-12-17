/** "How it works": the steps, as numbered cards. Words from the About page. */
const STEPS: { title: string; text: string }[] = [
  {
    title: "Paste the message",
    text: "Start with the client's own words: a chat message, an email or a short brief. Their vague words light up while you type.",
  },
  {
    title: "See what is clear",
    text: "Every point is sorted into Confirmed, Unclear or Missing. Confirmed and Unclear points show the client's exact words as proof.",
  },
  {
    title: "Ask better questions",
    text: "Edit the draft brief and checklist, then copy the questions and send them to your client.",
  },
  {
    title: "Start with a clear brief",
    text: "When nothing is left to ask, you know it is time to start. Your brief and chats stay saved to your account.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20">
      <h2 id="how-title" className="text-3xl font-medium tracking-[-0.03em] text-ink">
        How it works
      </h2>
      <ol className="mt-8 grid gap-px overflow-hidden rounded-xl bg-hairline shadow-panel sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ title, text }, index) => (
          <li key={title} className="flex flex-col bg-card p-6">
            <span aria-hidden="true" className="mb-10 font-mono text-xs text-muted-foreground">
              {index + 1}/{STEPS.length}
            </span>
            <h3 className="text-lg font-medium tracking-[-0.025em] text-ink">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
