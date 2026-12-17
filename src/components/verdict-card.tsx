"use client";

import {
  ArrowRight,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleCheckBig,
  MessageCircleQuestionMark,
  MessageSquareReply,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { CopyFallback, CopyLabel, useCopy } from "@/components/copy-bar";
import type { ReviewResult } from "@/contract";
import { replySummary, verdict, type Chat, type VerdictKind } from "@/lib/chats";
import { briefText, questionsText, recapText } from "@/lib/copy-text";
import type { Draft } from "@/lib/draft";
import { cn } from "@/lib/utils";
import { VERDICT_TITLE, answeredText, plural, verdictLine } from "@/lib/verdict-words";

export { VERDICT_TITLE };

interface VerdictCardProps {
  chat: Chat & { result: ReviewResult; draft: Draft };
  /** Opens the Questions tab and moves focus to its heading. */
  onShowQuestions(): void;
  /** Opens the Brief tab and moves focus to its heading. */
  onShowBrief(): void;
  /** Opens the reply box under the message and puts the cursor in it. */
  onAddReply(): void;
}

const LOOK: Record<VerdictKind, { icon: LucideIcon; card: string; tile: string; title: string }> = {
  ready: { icon: CircleCheckBig, card: "border-confirmed/25 bg-confirmed-bg", tile: "text-confirmed", title: "text-confirmed" },
  almost: { icon: MessageCircleQuestionMark, card: "border-brand/20 bg-brand-soft", tile: "text-primary", title: "text-primary" },
  open: { icon: CircleAlert, card: "border-unclear/25 bg-unclear-bg", tile: "text-unclear", title: "text-unclear" },
  quick: { icon: Zap, card: "border-border bg-panel", tile: "text-muted-foreground", title: "text-ink" },
};

/** Rows of "Answered in the reply" shown before "Show more". */
const MAX_ROWS = 4;
/** Questions shown under "Still to ask". The rest are in the Questions tab. */
const MAX_QUESTIONS = 3;

const COPY_QUESTIONS_ID = "verdict-copy-questions";
const COPY_BRIEF_ID = "verdict-copy-brief";
const COPY_RECAP_ID = "verdict-copy-recap";

/**
 * Is the project ready to start? One calm card at the top of the results: a title, one plain line, what the
 * client's reply answered, what is still to ask, and the next step as a button.
 */
export function VerdictCard({ chat, onShowQuestions, onShowBrief, onAddReply }: VerdictCardProps) {
  const [showAll, setShowAll] = useState(false);
  const answeredId = useId();
  const { copied, blocked, copy, closeBlocked } = useCopy();

  const v = verdict(chat.result, chat.draft);
  const look = LOOK[v.kind];
  const Icon = look.icon;
  const afterReply = chat.turns.length > 1;
  const { answered, toAsk } = replySummary(chat);
  const asking = v.kind === "almost" || v.kind === "open";
  const nothingAsked = chat.result.questions.length === 0 && chat.result.moreQuestions.length === 0;
  const rows = showAll ? answered : answered.slice(0, MAX_ROWS);
  const moreRows = answered.length - MAX_ROWS;
  const shownQuestions = toAsk.slice(0, MAX_QUESTIONS);
  const moreQuestions = toAsk.length - shownQuestions.length;
  // The list the user sees under "Still to ask": their questions, or "More questions" if they emptied the list.
  const questionsToCopy = questionsText({ ...chat.draft, questions: toAsk }, afterReply);
  const copyQuestionsLabel = plural(toAsk.length, "Copy question", "Copy questions");
  const recap = v.kind === "ready" ? recapText(chat.draft) : "";

  const action =
    "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition-all hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto";
  const mainAction = (done: boolean) =>
    cn(
      action,
      // A fixed minimum width, so "Copied" does not make the buttons beside it jump.
      "bg-primary text-primary-foreground shadow-panel hover:shadow-lift sm:min-w-40",
      done && "bg-confirmed text-white",
    );
  const otherAction = cn(action, "border border-brand/20 bg-card text-primary hover:bg-white hover:shadow-panel");
  const copyBriefAction = cn(otherAction, "sm:min-w-40");
  const textLink =
    "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-secondary-foreground underline decoration-secondary-foreground/40 underline-offset-4 outline-none transition-colors hover:decoration-secondary-foreground focus-visible:ring-2 focus-visible:ring-ring";

  const showAnswered = afterReply && answered.length > 0;
  // After a reply that settled nothing new while questions are still open, say so, so the user knows the reply was read.
  // When nothing is left to ask, the title and the line already say it.
  const nothingNew = afterReply && answered.length === 0 && asking;

  return (
    <section
      aria-labelledby="verdict-title"
      className={cn("animate-pop rounded-2xl border p-4 motion-reduce:animate-none sm:p-5", look.card)}
    >
      <div className="flex items-start gap-3.5">
        {/* Keyed by the verdict, so the icon pops again when the verdict changes (e.g. the last question removed). */}
        <span
          key={v.kind}
          aria-hidden="true"
          className={cn(
            "relative grid size-11 shrink-0 animate-pop place-items-center rounded-xl bg-white shadow-sm motion-reduce:animate-none",
            look.tile,
            v.kind === "ready" && "ring-4 ring-confirmed/15 [animation-delay:150ms]",
          )}
        >
          <Icon className="size-6" />
          {v.kind === "ready" && (
            <Sparkles className="absolute -top-1.5 -right-1.5 size-4 animate-pop text-confirmed [animation-delay:400ms] motion-reduce:animate-none" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="verdict-title" className={cn("text-lg leading-tight font-bold tracking-[-0.01em]", look.title)}>
            {VERDICT_TITLE[v.kind]}
          </h3>
          <p className="mt-1 text-sm leading-6 break-words text-ink">{verdictLine(v, { afterReply, nothingAsked, replyConfirmed: answered.length > 0 })}</p>
        </div>
      </div>

      {(showAnswered || nothingNew || asking) && (
        <div className="mt-4 space-y-4 rounded-xl bg-white/75 p-3.5 sm:p-4">
          {showAnswered && (
            <div>
              <h4 className="text-sm font-semibold text-ink">Answered in the reply</h4>
              <ul id={answeredId} className="mt-2 space-y-2">
                {rows.map((row, index) => {
                  const text = answeredText(row.topic, row.items, row.excluded);
                  return (
                    <li
                      key={row.decision}
                      style={{ animationDelay: `${Math.min(index, MAX_ROWS) * 60}ms` }}
                      className="flex animate-fade-up items-start gap-2 text-sm leading-6 text-ink motion-reduce:animate-none"
                    >
                      <CircleCheck aria-hidden="true" className="mt-[3px] size-[18px] shrink-0 text-confirmed" />
                      <span className="min-w-0 break-words">
                        <strong className="font-semibold">{row.topic}</strong>
                        {text !== "" && `: ${text}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {moreRows > 0 && (
                <button
                  type="button"
                  aria-expanded={showAll}
                  aria-controls={answeredId}
                  onClick={() => setShowAll(!showAll)}
                  className={cn(textLink, "mt-1 -ml-2 no-underline")}
                >
                  {showAll ? "Show less" : `Show ${moreRows} more`}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn("size-4 transition-transform motion-reduce:transition-none", showAll && "rotate-180")}
                  />
                </button>
              )}
            </div>
          )}

          {nothingNew && <p className="text-sm leading-6 text-ink">The reply didn&apos;t confirm anything new.</p>}

          {asking && (
            <div className={cn((showAnswered || nothingNew) && "border-t border-black/5 pt-3.5")}>
              <h4 className="text-sm font-semibold text-ink">Still to ask</h4>
              {/* The numbers are printed, not list markers: a browser does not renumber markers when an item goes. */}
              <ol role="list" className="mt-2 space-y-1.5 text-sm leading-6 text-ink">
                {shownQuestions.map((question, index) => (
                  <li key={question.id} className="flex gap-2">
                    <span aria-hidden="true" className="w-5 shrink-0 text-right font-semibold tabular-nums">
                      {index + 1}.
                    </span>{" "}
                    <span className="min-w-0 break-words">{question.text}</span>
                  </li>
                ))}
              </ol>
              {moreQuestions > 0 && <p className="mt-1.5 pl-7 text-sm leading-6 text-muted-foreground">and {moreQuestions} more</p>}
            </div>
          )}
        </div>
      )}

      {asking && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            id={COPY_QUESTIONS_ID}
            type="button"
            aria-label={copyQuestionsLabel}
            onClick={() => copy(COPY_QUESTIONS_ID, copyQuestionsLabel, questionsToCopy)}
            className={mainAction(copied === COPY_QUESTIONS_ID)}
          >
            <CopyLabel done={copied === COPY_QUESTIONS_ID}>{copyQuestionsLabel}</CopyLabel>
          </button>
          <button type="button" onClick={onAddReply} className={otherAction}>
            <MessageSquareReply aria-hidden="true" className="size-4" />
            Add the client&apos;s reply
          </button>
          <button type="button" onClick={onShowQuestions} className={textLink}>
            See all questions
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {v.kind === "ready" && recap !== "" && (
        <div className="mt-4 rounded-xl bg-white/75 p-3.5 sm:p-4">
          <h4 className="text-sm font-semibold text-ink">Get it in writing</h4>
          <p className="mt-1 text-sm leading-6 text-ink">
            Send the client this recap. When they reply YES, you both have the agreement in writing.
          </p>
          <pre className="mt-2 max-h-48 overflow-auto rounded-lg border bg-white p-3 font-sans text-sm leading-6 whitespace-pre-wrap text-ink">
            {recap}
          </pre>
        </div>
      )}

      {v.kind === "ready" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {recap !== "" && (
            <button
              id={COPY_RECAP_ID}
              type="button"
              aria-label="Copy recap"
              onClick={() => copy(COPY_RECAP_ID, "Copy recap", recap)}
              className={mainAction(copied === COPY_RECAP_ID)}
            >
              <CopyLabel done={copied === COPY_RECAP_ID}>Copy recap</CopyLabel>
            </button>
          )}
          <button type="button" onClick={onShowBrief} className={recap !== "" ? otherAction : mainAction(false)}>
            See the brief
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
          <button
            id={COPY_BRIEF_ID}
            type="button"
            aria-label="Copy brief"
            onClick={() => copy(COPY_BRIEF_ID, "Copy brief", briefText(chat.draft))}
            className={cn(copyBriefAction, copied === COPY_BRIEF_ID && "border-confirmed bg-confirmed text-white hover:bg-confirmed")}
          >
            <CopyLabel done={copied === COPY_BRIEF_ID}>Copy brief</CopyLabel>
          </button>
        </div>
      )}

      {blocked && (
        <div className="mt-4">
          <CopyFallback blocked={blocked} onClose={closeBlocked} />
        </div>
      )}
    </section>
  );
}
