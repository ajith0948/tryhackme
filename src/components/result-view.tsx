"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BriefTab } from "@/components/brief-tab";
import { CopyBar } from "@/components/copy-bar";
import { DiscardConfirm } from "@/components/discard-confirm";
import { MessagePanel } from "@/components/message-panel";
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

  return (
    <div className="space-y-4">
      {result.notice !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-unclear-bg px-4 py-3 text-sm">
          <p>{result.notice}</p>
          {result.mode === "quick" && (
            <Button id="retry-button" type="button" variant="outline" onClick={() => ask("retry")} className="h-11 px-4">
              Try again
            </Button>
          )}
        </div>
      )}
      {confirming === "retry" && (
        <DiscardConfirm action="Try again" onConfirm={onRetry} onCancel={() => keepEditing("retry-button")} />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8">
        <h1 ref={heading} tabIndex={-1} className="sr-only">
          Review finished. {confirmed} confirmed, {unclear} unclear, {missing} missing.
        </h1>

        <div className="space-y-3 lg:col-start-2 lg:row-start-1">
          <SummaryLine summary={result.summary} />
          <ReceiptLine receipt={result.receipt} />
        </div>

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
          className="lg:sticky lg:top-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-2rem)] lg:self-start"
        />

        <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)} className="min-w-0 lg:col-start-2 lg:row-start-2">
          <TabsList activateOnFocus className="h-auto w-full group-data-horizontal/tabs:h-auto">
            <TabsTrigger value="review" className="h-11 text-sm text-muted-foreground">
              Review
            </TabsTrigger>
            <TabsTrigger value="brief" className="h-11 text-sm text-muted-foreground">
              Brief &amp; checklist
            </TabsTrigger>
            <TabsTrigger value="questions" className="h-11 text-sm text-muted-foreground">
              Questions
            </TabsTrigger>
          </TabsList>
          <CopyBar draft={draft} />
          <TabsContent value="review" className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
            <ReviewTab
              points={result.points}
              highlightedIds={highlightedIds}
              flashPointId={flash?.kind === "point" ? flash.id : null}
              onQuoteClick={showHighlight}
            />
          </TabsContent>
          <TabsContent value="brief" className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
            <BriefTab draft={draft} dispatch={dispatch} />
          </TabsContent>
          <TabsContent value="questions" className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
            <QuestionsTab draft={draft} dispatch={dispatch} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
