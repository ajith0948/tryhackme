"use client";

import { ClipboardCheck, Info, MessageSquareText, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BriefTab } from "@/components/brief-tab";
import { CopyBar } from "@/components/copy-bar";
import { DiscardConfirm } from "@/components/discard-confirm";
import { MessagePanel } from "@/components/message-panel";
import { Panel } from "@/components/panel";
import { QuestionsTab } from "@/components/questions-tab";
import { ReceiptLine } from "@/components/receipt-line";
import { ReviewTab } from "@/components/review-tab";
import { SummaryLine } from "@/components/summary-line";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Point, ReviewResult } from "@/contract";
import { createDraft, draftReducer } from "@/lib/draft";
import { buildSegments } from "@/lib/highlight";

interface ResultViewProps {
  result: ReviewResult;
  onStartAgain(): void;
  onRetry(): void;
}

type TabId = "review" | "brief" | "questions";
type Flash = { kind: "point" | "highlight"; id: string };
type Jump = { elementId: string; block: ScrollLogicalPosition };

const FLASH_MS = 1600;

export function ResultView({ result, onStartAgain, onRetry }: ResultViewProps) {
  const [tab, setTab] = useState<TabId>("review");
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [jump, setJump] = useState<Jump | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The brief, checklist and questions the user edits. The review itself (result) never changes.
  const [draft, dispatch] = useReducer(draftReducer, result, createDraft);
  // Start again and Try again throw the edits away, so they ask first, but only if there are edits.
  const [confirming, setConfirming] = useState<"start" | "retry" | null>(null);

  function ask(which: "start" | "retry") {
    if (!draft.edited) (which === "start" ? onStartAgain : onRetry)();
    else setConfirming(which);
  }

  function keepEditing(returnFocusTo: string) {
    setConfirming(null);
    requestAnimationFrame(() => document.getElementById(returnFocusTo)?.focus());
  }

  const segments = useMemo(() => buildSegments(result.original, result.points), [result.original, result.points]);
  const highlightedIds = useMemo(
    () => new Set(segments.flatMap((segment) => (segment.point ? [segment.point.id] : []))),
    [segments],
  );

  // A new result is announced by moving focus to its heading.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  // Hidden tabs are not on the page, so after a jump we wait for the target to appear before scrolling to it.
  useEffect(() => {
    if (!jump) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const target = document.getElementById(jump.elementId);
      if (target) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ block: jump.block, behavior: calm ? "auto" : "smooth" });
        target.focus({ preventScroll: true });
      } else if (tries++ < 30) {
        frame = requestAnimationFrame(attempt);
      }
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [jump]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  function showPoint(point: Point) {
    setTab("review");
    setFlash({ kind: "point", id: point.id });
    setJump({ elementId: `point-${point.id}`, block: "center" });
  }

  function showHighlight(point: Point) {
    setExpanded(true);
    setFlash({ kind: "highlight", id: point.id });
    setJump({ elementId: `highlight-${point.id}`, block: "nearest" });
  }

  const { confirmed, unclear, missing } = result.summary;

  const tabClass =
    "h-11 flex-auto gap-1.5 rounded-lg px-1.5 text-sm leading-tight whitespace-normal text-muted-foreground transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ring data-active:text-primary sm:px-3 " +
    "group-data-horizontal/tabs:after:bottom-[-1px] after:h-0.5 after:origin-center after:scale-x-0 after:bg-primary after:opacity-100 after:transition-transform after:duration-300 data-active:after:scale-x-100 motion-reduce:after:transition-none";

  return (
    <>
      <Panel
        id="message-card-title"
        icon={MessageSquareText}
        tone="blue"
        title="Your client's message"
        subtitle="Highlights show what the client really said."
        step="01 / INPUT"
        className="[animation-delay:0ms] lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100vh-3rem)] lg:flex-col lg:self-start"
      >
        <MessagePanel
          original={result.original}
          segments={segments}
          expanded={expanded}
          flashPointId={flash?.kind === "highlight" ? flash.id : null}
          onToggleExpanded={() => setExpanded(!expanded)}
          onHighlightClick={showPoint}
          onStartAgain={() => ask("start")}
          confirm={
            confirming === "start" ? (
              <DiscardConfirm action="Start again" onConfirm={onStartAgain} onCancel={() => keepEditing("start-again-button")} />
            ) : null
          }
        />
      </Panel>

      <Panel
        id="results-title"
        icon={ClipboardCheck}
        tone="green"
        title="Your project review"
        subtitle="The important details, at a glance."
        step="02 / CLARITY"
        className="[animation-delay:120ms]"
      >
        <div className="space-y-5 px-5 py-5 sm:px-6">
          <h2 ref={heading} tabIndex={-1} className="sr-only">
            Review finished. {confirmed} confirmed, {unclear} unclear, {missing} missing.
          </h2>

          {result.notice !== null && (
            <div className="flex animate-pop flex-wrap items-center justify-between gap-3 rounded-xl border border-unclear/20 bg-unclear-bg px-4 py-3 text-sm text-ink">
              <p className="flex min-w-0 flex-1 basis-56 items-start gap-2.5 break-words">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-unclear" />
                <span className="min-w-0">{result.notice}</span>
              </p>
              {result.mode === "quick" && (
                <Button
                  id="retry-button"
                  type="button"
                  variant="outline"
                  onClick={() => ask("retry")}
                  className="min-h-11 gap-2 rounded-xl bg-card px-4 text-sm transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                  Try again
                </Button>
              )}
            </div>
          )}
          {confirming === "retry" && (
            <DiscardConfirm action="Try again" onConfirm={onRetry} onCancel={() => keepEditing("retry-button")} />
          )}

          <SummaryLine summary={result.summary} />
          <ReceiptLine receipt={result.receipt} />

          <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)} className="min-w-0 gap-4">
            <TabsList
              variant="line"
              activateOnFocus
              className="sticky top-0 z-10 h-auto w-full gap-0 rounded-none border-b bg-card/95 p-0 backdrop-blur-sm group-data-horizontal/tabs:h-auto"
            >
              <TabsTrigger value="review" className={tabClass}>
                Review
              </TabsTrigger>
              <TabsTrigger value="brief" className={tabClass}>
                Brief &amp; checklist
              </TabsTrigger>
              <TabsTrigger value="questions" className={tabClass}>
                Questions
                <span
                  aria-hidden="true"
                  className="grid min-w-6 place-items-center rounded-full bg-brand-soft px-1.5 text-sm leading-6 font-semibold text-primary tabular-nums"
                >
                  {draft.questions.length}
                </span>
              </TabsTrigger>
            </TabsList>
            <CopyBar draft={draft} />
            <TabsContent value="review" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
              <ReviewTab
                points={result.points}
                highlightedIds={highlightedIds}
                flashPointId={flash?.kind === "point" ? flash.id : null}
                onQuoteClick={showHighlight}
              />
            </TabsContent>
            <TabsContent value="brief" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
              <BriefTab draft={draft} dispatch={dispatch} />
            </TabsContent>
            <TabsContent value="questions" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
              <QuestionsTab draft={draft} dispatch={dispatch} />
            </TabsContent>
          </Tabs>
        </div>
      </Panel>
    </>
  );
}
