import { ArrowLeft, ArrowRight, FileCheck2, ListChecks, MessageCircle, MessageSquareText, ShieldCheck } from "lucide-react";
import type { PageId } from "@/components/app-shell";

const STEPS = [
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
    text: "Every point is sorted into Confirmed, Unclear or Missing, and shows the client's exact words as proof.",
  },
  {
    icon: MessageCircle,
    tone: "bg-unclear-bg text-unclear",
    title: "Ask better questions",
    text: "Edit the draft brief and checklist, then copy the questions and send them to your client.",
  },
];

interface InfoPageProps {
  type: Exclude<PageId, "workspace">;
  onStart(): void;
  onOther(page: PageId): void;
}

/** "How it works" and "About": two short pages in the same style as the workspace. */
export function InfoPage({ type, onStart, onOther }: InfoPageProps) {
  const how = type === "how";
  return (
    <div className="max-w-5xl animate-fade-up">
      <button
        type="button"
        onClick={onStart}
        className="mb-12 flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to the workspace
      </button>
      <p className="flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-[#5d7299]">
        <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
        {how ? "A LITTLE GUIDANCE" : "THE IDEA BEHIND IT"}
      </p>
      <h1 className="mt-4 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.1] font-bold tracking-[-0.04em] text-ink">
        {how ? <>From conversation<br />to clarity</> : <>Better briefs.<br />Better beginnings</>}
        <span className="text-brand">.</span>
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
        {how
          ? "A simple way to see what your client asked for, what needs a second look, and what to ask next."
          : "BriefReady is a calmer starting point for freelancers working from vague client messages."}
      </p>

      {how ? (
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, tone, title, text }, index) => (
            <li
              key={title}
              style={{ animationDelay: `${index * 90}ms` }}
              className="animate-fade-up rounded-2xl border bg-card p-6 shadow-panel transition-all hover:-translate-y-1 hover:shadow-lift"
            >
              <span className={`mb-6 grid size-11 place-items-center rounded-xl ${tone}`}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <p className="text-sm font-bold tracking-[0.12em] text-[#5d6c82]">STEP 0{index + 1}</p>
              <h2 className="mt-2 text-lg font-semibold text-ink">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-10 max-w-2xl rounded-2xl border bg-card p-7 shadow-panel">
          <span className="mb-5 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
            <FileCheck2 aria-hidden="true" className="size-5" />
          </span>
          <h2 className="text-xl font-semibold text-ink">Less guessing, more creating.</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Clients send messages like &ldquo;Build a modern website quickly&rdquo;. The details that decide the price and
            the deadline are missing, so freelancers guess, and the guesses turn into extra work and arguments.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            BriefReady keeps the client&apos;s words close. Its one rule is simple:{" "}
            <strong className="text-ink">if the client did not write it, BriefReady does not state it.</strong>
          </p>
        </div>
      )}

      <section className="mt-6 flex gap-4 rounded-2xl border border-brand/15 bg-brand-soft/60 p-5">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
        <div className="text-sm leading-relaxed text-muted-foreground">
          <h2 className="font-semibold text-ink">Why you can trust it</h2>
          <p className="mt-1">
            The AI only <em>suggests</em> points. Our own code then checks every one against the client&apos;s message,
            word for word, and throws out anything the client did not say. The brief, the checklist and the questions are
            written by our code, never by the AI. Nothing you paste is stored.
          </p>
        </div>
      </section>

      <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-soft p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-ink">Ready for a clearer start?</p>
          <p className="mt-1 text-sm text-muted-foreground">Paste a message and see for yourself.</p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Try it now <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      {!how && (
        <button
          type="button"
          onClick={() => onOther("how")}
          className="mt-6 flex min-h-11 items-center gap-1 rounded text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          See how it works <ArrowRight aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
