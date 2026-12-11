"use client";

import { useState } from "react";
import { LoadingView } from "@/components/loading-view";
import { PasteBox } from "@/components/paste-box";
import { ResultView } from "@/components/result-view";
import { Button } from "@/components/ui/button";
import type { ReviewResult } from "@/contract";
import { requestReview } from "@/lib/review-client";

type State =
  | { status: "editing" }
  | { status: "working" }
  | { status: "failed"; message: string }
  | { status: "done"; result: ReviewResult };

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
      <header className="border-b-2 border-gold">
        <p className="mx-auto w-full max-w-6xl px-4 py-3 text-xl font-bold text-navy">BriefReady</p>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {state.status === "failed" && (
          <div
            role="alert"
            className="mx-auto mb-6 flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive px-4 py-3"
          >
            <p className="min-w-0 break-words">{state.message}</p>
            <Button type="button" variant="outline" onClick={review} autoFocus className="h-11 px-4">
              Try again
            </Button>
          </div>
        )}
        {(state.status === "editing" || state.status === "failed") && (
          <PasteBox text={text} onChange={changeText} onReview={review} autoFocus={focusPaste && state.status === "editing"} />
        )}
        {state.status === "working" && <LoadingView text={text} />}
        {state.status === "done" && <ResultView result={state.result} onStartAgain={startAgain} onRetry={review} />}
      </main>
    </>
  );
}
