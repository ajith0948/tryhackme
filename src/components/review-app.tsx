"use client";

import { RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { EmptyResults } from "@/components/empty-results";
import { LoadingView } from "@/components/loading-view";
import { PasteBox } from "@/components/paste-box";
import { ResultView } from "@/components/result-view";
import type { ReviewResult } from "@/contract";
import { requestReview } from "@/lib/review-client";

type State =
  | { status: "editing" }
  | { status: "working" }
  | { status: "failed"; message: string }
  | { status: "done"; result: ReviewResult };

/** The workspace page: a heading, then two cards side by side (one column on a phone). */
export function ReviewApp() {
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ status: "editing" });
  // After "Start again" the cursor goes back into the box. On the first visit it must not, or phones open the keyboard.
  const [focusPaste, setFocusPaste] = useState(false);

  async function review() {
    setFocusPaste(false);
    setState({ status: "working" });
    window.scrollTo({ top: 0 });
    const outcome = await requestReview(text);
    setState(
      outcome.ok ? { status: "done", result: outcome.result } : { status: "failed", message: outcome.message },
    );
  }

  function changeText(next: string) {
    setText(next);
    setState({ status: "editing" });
  }

  function startAgain() {
    setFocusPaste(true);
    setState({ status: "editing" });
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <div className="mb-8 flex animate-fade-up flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#5d7299]">
            <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
            YOUR WORKSPACE
          </p>
          <h1 className="mt-3 text-[clamp(1.9rem,3.2vw,2.6rem)] leading-[1.15] font-bold tracking-[-0.045em] text-ink">
            A little clarity goes a long way<span className="text-brand">.</span>
          </h1>
          <p className="mt-2 max-w-xl text-base text-muted-foreground">
            Paste their message. See what is confirmed, what is unclear, and what to ask before you start.
          </p>
        </div>
        <span className="hidden items-center gap-2 px-1 py-2 text-sm font-medium text-muted-foreground lg:flex">
          <Sparkles aria-hidden="true" className="size-4 text-brand" />
          A clearer way to start
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]">
        {state.status === "failed" && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 lg:col-span-2"
          >
            <p className="flex min-w-0 items-start gap-2 break-words text-ink">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
              <span className="min-w-0">{state.message}</span>
            </p>
            <button
              type="button"
              onClick={review}
              autoFocus
              className="flex min-h-11 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-semibold text-primary outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Try again
            </button>
          </div>
        )}
        {(state.status === "editing" || state.status === "failed") && (
          <>
            <PasteBox
              text={text}
              onChange={changeText}
              onReview={review}
              autoFocus={focusPaste && state.status === "editing"}
            />
            <EmptyResults />
          </>
        )}
        {state.status === "working" && <LoadingView text={text} />}
        {state.status === "done" && <ResultView result={state.result} onStartAgain={startAgain} onRetry={review} />}
      </div>

      <p className="mt-8 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-[#5d6c82]">
        <span>Clearer conversations. Better projects.</span>
        <span>Made with care for the work you do</span>
      </p>
    </>
  );
}
