"use client";

import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CHARS } from "@/contract";
import { SAMPLES } from "@/contract/samples";
import { quickScan } from "@/plug/client";

interface PasteBoxProps {
  text: string;
  onChange(text: string): void;
  onReview(): void;
  /** Put the cursor in the box when it appears. */
  autoFocus?: boolean;
}

const STEPS = ["Paste the message", "Check the points", "Send questions"];

export function PasteBox({ text, onChange, onReview, autoFocus = false }: PasteBoxProps) {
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
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-navy sm:text-4xl">
          Know what your client really asked for.
        </h1>
        <p className="text-lg text-muted-foreground">
          Paste their message. See what is confirmed, what is unclear, and what to ask before you start.
        </p>
      </div>

      <div className="space-y-3">
        <Textarea
          autoFocus={autoFocus}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={reviewOnCtrlEnter}
          placeholder="Paste your client's message here"
          aria-label="Your client's message"
          aria-describedby="paste-notes"
          aria-invalid={tooLong || undefined}
          className="max-h-96 min-h-40 bg-background md:text-base"
        />

        <div className="flex items-start justify-between gap-3 text-sm">
          <div id="paste-notes" aria-live="polite" className="min-w-0 space-y-1 break-words">
            {vagueWords.length > 0 && <p className="text-unclear">Vague words: {vagueWords.join(" · ")}</p>}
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
          <p className={`shrink-0 tabular-nums ${tooLong ? "text-destructive" : "text-muted-foreground"}`}>
            {text.length.toLocaleString("en-US")}/{MAX_CHARS.toLocaleString("en-US")}
          </p>
        </div>

        <Button type="button" onClick={onReview} disabled={!canReview} className="h-11 w-full px-8 text-base sm:w-auto">
          Review
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">No message handy? Try a sample:</p>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((sample) => (
            <Button
              key={sample.id}
              type="button"
              variant="outline"
              onClick={() => onChange(sample.text)}
              className="h-auto min-h-11 whitespace-normal px-4 py-2"
            >
              {sample.name}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t border-gold pt-4 text-sm text-muted-foreground">
        <p>
          Don&apos;t paste passwords or payment details. We hide emails and phone numbers, and store nothing. Your text
          goes to Google&apos;s Gemini AI (free plan), which may use it to improve its products.
        </p>
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">→</span>}
              <span>
                <span className="font-semibold text-navy">{index + 1}</span> {step}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
