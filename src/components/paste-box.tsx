"use client";

import { ArrowUp, ShieldCheck } from "lucide-react";
import type { KeyboardEvent } from "react";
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
  /** Logged in: chats are stored, so the privacy note says so. */
  saved?: boolean;
}

/** The New chat page: a heading, one composer box with the Review button inside, then the instant warnings and samples. */
export function PasteBox({ text, onChange, onReview, autoFocus = false, saved = true }: PasteBoxProps) {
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
    <div className="flex min-h-[70vh] flex-col justify-center gap-6 animate-fade-up">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">What did your client say?</h1>
        <p className="mt-2 text-base text-muted-foreground">Paste their message. We mark what is clear and what is vague.</p>
      </div>

      <div className="rounded-3xl border bg-card shadow-panel transition-shadow focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
        <label htmlFor="client-message" className="sr-only">
          Your client&apos;s message
        </label>
        <textarea
          id="client-message"
          autoFocus={autoFocus}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={reviewOnCtrlEnter}
          placeholder="Paste your client's message here"
          aria-describedby="paste-notes"
          aria-invalid={tooLong || undefined}
          rows={3}
          className="block max-h-96 min-h-28 w-full resize-y rounded-t-3xl bg-transparent px-5 pt-5 pb-2 text-base leading-7 text-ink outline-none placeholder:text-[#627187]"
        />
        <div className="flex items-center justify-between gap-3 px-4 pb-3">
          <p className={cn("text-sm tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")}>
            {text.length.toLocaleString("en-US")}/{MAX_CHARS.toLocaleString("en-US")}
          </p>
          <button
            type="button"
            onClick={onReview}
            disabled={!canReview}
            className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_rgb(47_107_223/0.28)] outline-none transition-all hover:brightness-110 focus-visible:ring-4 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            <ArrowUp aria-hidden="true" className="size-5" />
            <span className="sr-only">Review</span>
          </button>
        </div>
      </div>

      <div id="paste-notes" aria-live="polite" className="min-w-0 space-y-1.5 text-sm break-words">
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
            This looks like a chat. For now, paste only the client&apos;s messages, so your own words are never mistaken for
            theirs.
          </p>
        )}
        {!empty && !scan.looksLikeThread && !scan.looksLikeProject && (
          <p className="text-unclear">This does not look like a project request. Try a sample?</p>
        )}
        {tooLong && <p className="text-destructive">Trim this to the request itself.</p>}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink">No message handy? Try a sample:</p>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onChange(sample.text)}
              className="min-h-11 rounded-full border bg-card px-4 py-2 text-left text-sm font-medium text-primary outline-none transition-colors hover:border-brand/40 hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              {sample.name}
            </button>
          ))}
        </div>
      </div>

      <p className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          {saved
            ? "Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. Your chats are saved to your account, encrypted. "
            : "Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. "}
          Your text goes to Google&apos;s Gemini AI (free plan), which may use it to improve its products.
        </span>
      </p>
    </div>
  );
}
