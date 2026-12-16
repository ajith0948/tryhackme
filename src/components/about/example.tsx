/** Section 2: one real message, shown the way the product sorts it. Words from docs/ABOUT-PAGE.md. */
const HEADING = "One message, made clear";
const WROTE_LABEL = "What the client wrote";
const SAMPLE = "Build a modern website quickly";
const LEAD_IN = "Then it writes the questions for you:";
const QUESTION = 'You said "quickly". What date do you need it by, and is that date fixed?';

type Label = "confirmed" | "unclear" | "missing";

// Each card: the label, its product colours, and the lines under it.
const CARDS: { label: Label; name: string; lines: string[] }[] = [
  {
    label: "confirmed",
    name: "Confirmed",
    lines: ["Website", 'from "website"'],
  },
  {
    label: "unclear",
    name: "Unclear",
    lines: ['"quickly": no exact date given', '"modern": people can picture this differently'],
  },
  {
    label: "missing",
    name: "Missing",
    lines: ["What it must do", "Which pages", "Budget", "and 3 more"],
  },
];

// Product label colours from globals.css: dark text on a pale background.
const CARD_TONE: Record<Label, string> = {
  confirmed: "border-confirmed/20 bg-confirmed-bg text-confirmed",
  unclear: "border-unclear/20 bg-unclear-bg text-unclear",
  missing: "border-missing/20 bg-missing-bg text-missing",
};

export function Example() {
  return (
    <section aria-labelledby="example-title" className="min-w-0 motion-safe:animate-fade-up">
      <h2 id="example-title" className="text-2xl font-bold tracking-[-0.02em] text-ink">
        {HEADING}
      </h2>

      <figure className="mt-5 rounded-2xl border bg-card p-5 shadow-panel">
        <figcaption className="text-sm font-semibold text-muted-foreground">{WROTE_LABEL}</figcaption>
        <p className="mt-2 max-w-md rounded-2xl rounded-tl-sm bg-panel p-4 text-base text-ink">{SAMPLE}</p>
      </figure>

      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {CARDS.map(({ label, name, lines }) => (
          <li key={label} className={`rounded-2xl border p-4 ${CARD_TONE[label]}`}>
            <p className="text-sm font-bold">{name}</p>
            <ul className="mt-2 space-y-1 text-sm text-ink">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-base text-ink">{LEAD_IN}</p>
      <blockquote className="mt-2 rounded-xl border-l-4 border-brand bg-brand-soft p-4 text-base text-ink">
        {QUESTION}
      </blockquote>
    </section>
  );
}
