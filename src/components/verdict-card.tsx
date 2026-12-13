"use client";

import {
  ArrowRight,
  Check,
  CircleAlert,
  CircleCheckBig,
  MessageCircleQuestionMark,
  MessageSquareReply,
  Sparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { ReviewResult } from "@/contract";
import { fromLatestReply, verdict, type Chat, type Verdict, type VerdictKind } from "@/lib/chats";
import type { Draft } from "@/lib/draft";
import { exclusionPrefix } from "@/lib/highlight";
import { cn } from "@/lib/utils";

interface VerdictCardProps {
  chat: Chat & { result: ReviewResult; draft: Draft };
  onShowQuestions(): void;
  onShowBrief(): void;
  /** Moves the cursor to the reply box under the message. */
  onAddReply(): void;
}

export const VERDICT_TITLE: Record<VerdictKind, string> = {
  ready: "Good to go",
  almost: "Nearly there",
  open: "Not ready yet",
  quick: "Quick check only",
};

const LOOK: Record<VerdictKind, { icon: LucideIcon; card: string; tile: string; title: string }> = {
  ready: { icon: CircleCheckBig, card: "border-confirmed/25 bg-confirmed-bg", tile: "text-confirmed", title: "text-confirmed" },
  almost: { icon: MessageCircleQuestionMark, card: "border-brand/20 bg-brand-soft", tile: "text-primary", title: "text-primary" },
  open: { icon: CircleAlert, card: "border-unclear/25 bg-unclear-bg", tile: "text-unclear", title: "text-unclear" },
  quick: { icon: Zap, card: "border-border bg-panel", tile: "text-muted-foreground", title: "text-ink" },
};

const MAX_CHIPS = 6;

function verdictText({ kind, toAsk }: Verdict, firstReview: boolean): string {
  switch (kind) {
    case "ready":
      return "No questions left to ask. Check the brief, then start the work.";
    case "almost":
      return `Ask ${toAsk} more ${toAsk === 1 ? "question" : "questions"} before you start.`;
    case "open":
      return `Ask these ${toAsk} questions before you start.${firstReview ? " When the client answers, paste the reply under their message." : ""}`;
    case "quick":
      return "The AI was unavailable, so nothing could be confirmed yet. Try again for a full review.";
  }
}

/** Is the project ready to start? The answer sits at the top of the results, with the next step as a button. */
export function VerdictCard({ chat, onShowQuestions, onShowBrief, onAddReply }: VerdictCardProps) {
  const v = verdict(chat.result, chat.draft);
  const look = LOOK[v.kind];
  const Icon = look.icon;
  const afterReply = chat.turns.length > 1;
  const fromReply = fromLatestReply(chat);
  const asking = v.kind === "almost" || v.kind === "open";

  const action =
    "inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition-all hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transform-none motion-reduce:transition-none";
  const mainAction = cn(action, "bg-primary text-primary-foreground shadow-panel hover:shadow-lift");
  const otherAction = cn(action, "border border-brand/20 bg-card text-primary hover:bg-white hover:shadow-panel");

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
          <p className="mt-1 text-sm leading-6 break-words text-ink">{verdictText(v, !afterReply)}</p>
        </div>
      </div>

      {afterReply && (
        <div className="mt-4 border-t border-black/5 pt-3.5">
          <p className="text-sm leading-6 text-ink">
            From the reply: {fromReply.confirmed.length} confirmed, {fromReply.unclear.length} unclear.
          </p>
          {fromReply.confirmed.length > 0 && (
            <ul aria-label="Confirmed from the reply" className="mt-2 flex flex-wrap gap-1.5">
              {fromReply.confirmed.slice(0, MAX_CHIPS).map((point, index) => (
                <li
                  key={point.id}
                  style={{ animationDelay: `${150 + index * 50}ms` }}
                  className="inline-flex max-w-full animate-pop items-center gap-1 rounded-full border border-confirmed/25 bg-card px-2.5 py-0.5 text-sm font-medium text-confirmed motion-reduce:animate-none"
                >
                  <Check aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    {exclusionPrefix(point)}
                    {point.title}
                  </span>
                </li>
              ))}
              {fromReply.confirmed.length > MAX_CHIPS && (
                <li className="inline-flex items-center rounded-full bg-card/70 px-2.5 py-0.5 text-sm font-medium text-muted-foreground">
                  +{fromReply.confirmed.length - MAX_CHIPS} more
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {(asking || v.kind === "ready") && (
        <div className="mt-4 flex flex-wrap gap-2">
          {asking && (
            <>
              <button type="button" onClick={onShowQuestions} className={mainAction}>
                See the questions
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
              <button type="button" onClick={onAddReply} className={otherAction}>
                <MessageSquareReply aria-hidden="true" className="size-4" />
                Add the client&apos;s reply
              </button>
            </>
          )}
          {v.kind === "ready" && (
            <button type="button" onClick={onShowBrief} className={mainAction}>
              See the brief
              <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
