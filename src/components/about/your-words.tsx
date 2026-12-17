import { ShieldCheck } from "lucide-react";

/** The privacy promises, shown on the landing page. */
const HEADING = "Your words stay yours";
const POINTS = [
  "The AI only suggests points. Our own code checks every one against the client's message, word for word, and throws out anything the client did not say.",
  "Email addresses, Indian mobile numbers and phone numbers that start with + are hidden before the message goes to the AI.",
  "You can try it as a guest: those chats stay in your browser tab only. When you log in, your chats are saved to your account, encrypted, and you can delete them any time.",
  "The message goes to Google Gemini to be read. We use Google's free plan, so Google may keep it and use it to improve its products. Leave out anything secret.",
];

export function YourWords() {
  return (
    <section aria-labelledby="words-title" className="grid min-w-0 gap-6 border-t border-hairline pt-10 motion-safe:animate-fade-up md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12">
      <h2 id="words-title" className="flex items-start gap-2.5 text-2xl font-medium tracking-[-0.035em] text-ink">
        <ShieldCheck aria-hidden="true" className="mt-1 size-5 shrink-0 text-ink-soft" />
        {HEADING}
      </h2>
      <ul className="divide-y divide-hairline text-base leading-relaxed text-ink-soft">
        {POINTS.map((point) => (
          <li key={point} className="py-3.5 first:pt-0">
            {point}
          </li>
        ))}
      </ul>
    </section>
  );
}
