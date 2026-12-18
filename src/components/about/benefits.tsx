/** "Who it is for", as a ruled list. Words from the About page. (The features are in landing/feature-tour.tsx.) */
const WHO_HEADING = "Who it is for";
const WHO: { title: string; text: string }[] = [
  { title: "Freelancers", text: "Quote the right price the first time." },
  { title: "Small teams", text: "Everyone works from the same brief." },
  { title: "Clients", text: "Answer a few clear questions instead of ten long calls." },
];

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
