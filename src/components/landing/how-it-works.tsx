import { ListChecks, MessageCircle, MessageSquareText, ShieldCheck, type LucideIcon } from "lucide-react";

/** "How it works": the steps, as numbered cards. Words from the About page. */
const STEPS: { icon: LucideIcon; tone: string; title: string; text: string }[] = [
  {
    icon: MessageSquareText,
    tone: "bg-brand-soft text-brand",
    title: "Paste the message",
    text: "Start with the client's own words: a chat message, an email or a short brief. Their vague words light up while you type.",
  },
  {
    icon: ListChecks,
    tone: "bg-confirmed-bg text-confirmed",
    title: "See what is clear",
    text: "Every point is sorted into Confirmed, Unclear or Missing. Confirmed and Unclear points show the client's exact words as proof.",
  },
  {
    icon: MessageCircle,
    tone: "bg-unclear-bg text-unclear",
    title: "Ask better questions",
    text: "Edit the draft brief and checklist, then copy the questions and send them to your client.",
  },
  {
    icon: ShieldCheck,
    tone: "bg-brand-soft text-brand",
    title: "Start with a clear brief",
    text: "When nothing is left to ask, you know it is time to start. Your brief and chats stay saved to your account.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20">
      <h2 id="how-title" className="text-3xl font-bold tracking-[-0.03em] text-ink">
        How it works
      </h2>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, tone, title, text }, index) => (
          <li key={title} className="flex flex-col rounded-2xl border bg-card p-6 shadow-panel">
            <span className={`mb-6 grid size-11 place-items-center rounded-xl ${tone}`}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <p className="text-sm font-bold tracking-[0.12em] text-[#5d6c82]">STEP 0{index + 1}</p>
            <h3 className="mt-2 text-lg font-semibold text-ink">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
