"use client";

import { ArrowRight, MessageSquareText, ShieldCheck, WandSparkles } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Panel } from "@/components/panel";
import { MAX_CHARS } from "@/contract";
import { SAMPLES } from "@/contract/samples";
import { quickScan } from "@/plug/client";
import { cn } from "@/lib/utils";

interface PasteBoxProps {
  text: string;
  onChange(text: string): void;
  onReview(): void;
  /** Put the cursor in the box when it appears. */
  autoFocus?: boolean;
  /** Logged in: chats are stored, so the privacy note must say so. */
  saved?: boolean;
}

const STEPS = ["Paste the message", "Check the points", "Send questions"];

/** The left card before a review: the message box, instant warnings, samples and the privacy note. */
export function PasteBox({ text, onChange, onReview, autoFocus = false, saved = false }: PasteBoxProps) {
  const scan = quickScan(text);
  const empty = text.trim() === "";
  const tooLong = text.length > MAX_CHARS;
  const canReview = !empty && !tooLong && !scan.looksLikeThread && scan.looksLikeProject;
  // Each word once, in the client's first spelling of it.
  const vagueWords = [...new Map(scan.vague.map((hit) => [hit.word.toLowerCase(), hit.word])).values()];

  function reviewOnCtrlEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (canReview) onReview();
  }

  return (
    <Panel
      id="message-title"
      icon={MessageSquareText}
      tone="blue"
      title="Your client's message"
      subtitle="Start with what they shared with you."
      step="01 / INPUT"
      className="lg:sticky lg:top-6 lg:self-start"
    >
      <div className="space-y-4 px-5 py-6 sm:px-6">
        <label htmlFor="client-message" className="block text-sm font-bold tracking-[0.1em] text-[#5d6c82]">
          MESSAGE OR CHAT
        </label>
        <textarea
          id="client-message"
          aria-labelledby="message-title"
          autoFocus={autoFocus}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={reviewOnCtrlEnter}
          placeholder="Paste your client's message here"
          aria-describedby="paste-notes"
          aria-invalid={tooLong || undefined}
          className={cn(
            "block max-h-96 min-h-52 w-full resize-y rounded-xl border bg-[#fcfdff] p-4 text-base leading-7 text-[#3d4a5e] transition-shadow outline-none placeholder:text-[#627187]",
            "focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15",
            tooLong && "border-destructive",
          )}
        />

        <div className="flex items-start justify-between gap-3 text-sm">
          <div id="paste-notes" aria-live="polite" className="min-w-0 space-y-1.5 break-words">
            {vagueWords.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-unclear">
                <span>Vague words:</span>
                {vagueWords.map((word, index) => (
                  <span key={word} className="animate-pop rounded-full bg-unclear-bg px-2.5 py-0.5 font-semibold">
                    {word}
                    {index < vagueWords.length - 1 && <span className="sr-only">,</span>}
                  </span>
                ))}
              </p>
            )}
            {scan.looksLikeThread && (
              <p className="text-unclear">
                This looks like a chat. For now, paste only the client&apos;s messages, so your own words are never
                mistaken for theirs.
              </p>
            )}
            {!empty && !scan.looksLikeThread && !scan.looksLikeProject && (
              <p className="text-unclear">This doesn&apos;t look like a project request. Try a sample?</p>
            )}
            {tooLong && <p className="text-destructive">Trim this to the request itself.</p>}
          </div>
          <p className={cn("shrink-0 tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")}>
            {text.length.toLocaleString("en-US")}/{MAX_CHARS.toLocaleString("en-US")}
          </p>
        </div>

        <button
          type="button"
          onClick={onReview}
          disabled={!canReview}
          className="group flex min-h-12 w-full items-center gap-2.5 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground shadow-[0_6px_16px_rgb(47_107_223/0.28)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgb(47_107_223/0.34)] focus-visible:ring-4 focus-visible:ring-brand/30 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          <WandSparkles aria-hidden="true" className="size-5" />
          Review
          <ArrowRight aria-hidden="true" className="ml-auto size-5 transition-transform group-hover:translate-x-1" />
        </button>

        <div className="space-y-2 border-t pt-5">
          <p className="text-sm font-medium text-ink">No message handy? Try a sample:</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onChange(sample.text)}
                className="min-h-11 rounded-full border bg-card px-4 py-2 text-left text-sm font-medium text-primary outline-none transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
              >
                {sample.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3 rounded-xl bg-brand-soft/60 p-4 text-sm leading-relaxed text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
          <p>
            {saved
              ? "Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. Your chats are saved to your account, encrypted. "
              : "Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. We store your text only if you log in. "}
            Your text goes to Google&apos;s Gemini AI (free plan), which may use it to improve its products.
          </p>
        </div>

        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true" className="hidden sm:inline">→</span>}
              <span>
                <span className="font-bold text-ink">{index + 1}</span> {step}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
