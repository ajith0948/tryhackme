import { ShieldCheck } from "lucide-react";

/** Section 7: the privacy promises. Words from docs/ABOUT-PAGE.md. */
const HEADING = "Your words stay yours";
const POINTS = [
  "The AI only suggests points. Our own code checks every one against the client's message, word for word, and throws out anything the client did not say.",
  "Email addresses, Indian mobile numbers and phone numbers that start with + are hidden before the message goes to the AI.",
  "If you don't log in, we don't store what you paste. If you log in, your chats are saved to your account, encrypted, and you can delete them any time.",
  "The message goes to Google Gemini to be read. We use Google's free plan, so Google may keep it and use it to improve its products. Leave out anything secret.",
];

export function YourWords() {
  return (
    <section aria-labelledby="words-title" className="flex min-w-0 gap-4 rounded-2xl border border-brand/15 bg-brand-soft p-5 shadow-panel motion-safe:animate-fade-up md:p-6">
      <ShieldCheck aria-hidden="true" className="mt-1 size-6 shrink-0 text-primary" />
      <div className="min-w-0">
        <h2 id="words-title" className="text-2xl font-bold tracking-[-0.02em] text-ink">
          {HEADING}
        </h2>
        <ul className="mt-3 space-y-3 text-base leading-relaxed text-ink">
          {POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
