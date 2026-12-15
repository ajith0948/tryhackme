"use client";

import { ClipboardCheck, Info, LoaderCircle, MessageSquareText, RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BriefTab } from "@/components/brief-tab";
import { CopyBar } from "@/components/copy-bar";
import { DiscardConfirm } from "@/components/discard-confirm";
import { MessagePanel } from "@/components/message-panel";
import { Panel } from "@/components/panel";
import { QuestionsTab } from "@/components/questions-tab";
import { ReceiptLine } from "@/components/receipt-line";
import { ReplyBox, replyBoxShown } from "@/components/reply-box";
import { ReviewTab } from "@/components/review-tab";
import { SummaryLine } from "@/components/summary-line";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VERDICT_TITLE, VerdictCard } from "@/components/verdict-card";
import type { Point, ReviewResult } from "@/contract";
import { answeredLater, conversationText, turnStarts, verdict, type Chat, type ResultTab } from "@/lib/chats";
import type { Draft, DraftAction } from "@/lib/draft";
import { buildSegments } from "@/lib/highlight";
import { cn } from "@/lib/utils";
import { unclearWords } from "@/lib/verdict-words";

export interface ResultViewProps {
  /** The open chat. Its status is "done", so result and draft are set. */
  chat: Chat & { result: ReviewResult; draft: Draft };
  /**
   * False while the user is on another page (How it works, About): the review page stays mounted, but hidden.
   * A result that arrives meanwhile is announced (and marked seen) only when the page is shown again.
   */
  visible?: boolean;
  onDraft(action: DraftAction): void;
  onTab(tab: ResultTab): void;
  onReplyChange(text: string): void;
  /** Sends the reply for review. Only call it when the reply is ready (not empty, fits, not a pasted chat thread). */
  onSendReply(): void;
  /** Call once after a new result (chat.round > chat.seenRound) has been announced by focusing the hidden heading. */
  onSeen(): void;
  onStartAgain(): void;
  /** The quick check's Try again: reviews the same conversation again. */
  onRetry(): void;
}

type Flash = { kind: "point" | "highlight"; id: string };
type Jump = { elementId: string; block: ScrollLogicalPosition };

const FLASH_MS = 1600;
const RETRY_ID = "retry-button";

/** Is focus somewhere this page may take it from? Inside <main>, or nowhere. Not the chat list or the menu. */
function focusIsOurs(inside: Element | null): boolean {
  const focused = document.activeElement;
  const main = inside?.closest("main");
  return !main || !focused || focused === document.body || main.contains(focused);
}

function calm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where an element starts on the page. Unlike getBoundingClientRect, this ignores entrance animations still running. */
function pageTop(element: HTMLElement): number {
  let top = 0;
  for (let at: HTMLElement | null = element; at; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  return top;
}

/** Room left above the verdict when it is scrolled to the top of the screen. */
const VERDICT_MARGIN_PX = 16;

export function ResultView({
  chat,
  visible = true,
  onDraft,
  onTab,
  onReplyChange,
  onSendReply,
  onSeen,
  onStartAgain,
  onRetry,
}: ResultViewProps) {
  const { result, draft } = chat;
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [jump, setJump] = useState<Jump | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // Start again and Try again throw the edits away, so they ask first, but only if there are edits.
  const [confirming, setConfirming] = useState<"start" | "retry" | null>(null);
  // The reply box is one small button until the user wants it. It starts open if it already holds something.
  const [replyOpen, setReplyOpen] = useState(() => replyBoxShown(chat, false));
  // A failed Try again says why beside the Try again button. A failed reply says it in the reply box.
  const retryError = chat.updateKind === "again" ? chat.updateError : null;

  function ask(which: "start" | "retry") {
    if (!draft.edited) (which === "start" ? onStartAgain : onRetry)();
    else setConfirming(which);
  }

  function keepEditing(returnFocusTo: string) {
    setConfirming(null);
    requestAnimationFrame(() => document.getElementById(returnFocusTo)?.focus());
  }

  function retryNow() {
    setConfirming(null);
    onRetry();
  }

  /** Opens the reply box and puts the cursor in it. */
  function openReply(block: ScrollLogicalPosition) {
    setReplyOpen(true);
    setJump({ elementId: "reply-box", block });
  }

  const segments = useMemo(() => buildSegments(result.original, result.points), [result.original, result.points]);
  const highlightedIds = useMemo(
    () => new Set(segments.flatMap((segment) => (segment.point ? [segment.point.id] : []))),
    [segments],
  );
  // Where each of the client's messages starts. If the text does not match the turns, it is shown as one message.
  const starts = useMemo(
    () => (result.original === conversationText(chat.turns) ? turnStarts(chat.turns) : [0]),
    [result.original, chat.turns],
  );

  // A new result is announced once, by moving focus to its heading, and the verdict is scrolled into view (on a
  // phone it sits below the message). If the user has gone to the menu or the chat list meanwhile (outside <main>),
  // focus and scroll stay where they are. While the page is hidden nothing happens, and the result stays unseen.
  useEffect(() => {
    if (!visible || chat.round <= chat.seenRound) return;
    // One frame later, so a page switch that focuses <main> has happened first. Not cancelled on cleanup:
    // onSeen() below re-runs this effect at once.
    requestAnimationFrame(() => {
      const title = heading.current;
      if (!title || !focusIsOurs(title)) return;
      title.focus({ preventScroll: true });
      const card = document.getElementById("verdict-title")?.closest("section");
      if (!card) return;
      const top = pageTop(card) - VERDICT_MARGIN_PX;
      const onScreen = top - window.scrollY;
      // On a phone the verdict always comes to the top. On a laptop only if it is out of sight or far down.
      const laptop = window.matchMedia("(min-width: 64rem)").matches;
      if (!laptop || onScreen < 0 || onScreen > window.innerHeight * 0.6) {
        window.scrollTo({ top: Math.max(0, top), behavior: calm() ? "auto" : "smooth" });
      }
    });
    onSeen();
  }, [visible, chat.round, chat.seenRound, onSeen]);

  // A failed Try again puts focus back on Try again (the results were out of reach while it ran, so focus was lost).
  useEffect(() => {
    if (!visible || retryError === null) return;
    const button = document.getElementById(RETRY_ID);
    if (button && focusIsOurs(button)) button.focus();
  }, [visible, retryError]);

  // Hidden tabs are not on the page, so after a jump we wait for the target to appear before scrolling to it.
  useEffect(() => {
    if (!jump) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const target = document.getElementById(jump.elementId);
      if (target) {
        target.scrollIntoView({ block: jump.block, behavior: calm() ? "auto" : "smooth" });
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
    onTab("review");
    setFlash({ kind: "point", id: point.id });
    setJump({ elementId: `point-${point.id}`, block: "center" });
  }

  function showHighlight(point: Point) {
    setExpanded(true);
    setFlash({ kind: "highlight", id: point.id });
    setJump({ elementId: `highlight-${point.id}`, block: "nearest" });
  }

  function showTab(tab: "questions" | "brief") {
    onTab(tab);
    setJump({ elementId: tab === "questions" ? "questions-title" : "brief-title", block: "center" });
  }

  const { confirmed, unclear, missing } = result.summary;
  const verdictTitle = VERDICT_TITLE[verdict(result, draft).kind];
  // Unclear points the client's reply answered: tagged in the Review tab and counted in the summary.
  const answeredIds = useMemo(() => answeredLater(chat), [chat]);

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
          starts={starts}
          visible={visible}
          expanded={expanded}
          flashPointId={flash?.kind === "highlight" ? flash.id : null}
          onToggleExpanded={() => setExpanded(!expanded)}
          onHighlightClick={showPoint}
          onStartAgain={() => ask("start")}
          reply={
            <ReplyBox
              chat={chat}
              open={replyOpen}
              onOpen={() => openReply("nearest")}
              onChange={onReplyChange}
              onSend={onSendReply}
            />
          }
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
        <div className="px-5 py-5 sm:px-6">
          <h2 ref={heading} tabIndex={-1} className="sr-only">
            Review finished. {verdictTitle}. {confirmed} confirmed, {unclearWords(unclear, answeredIds.size)}, {missing}{" "}
            missing.
          </h2>

          {/* Always on the page, so screen readers announce the line when it appears. */}
          <div role="status">
            {chat.updating && (
              <p className="mb-5 flex animate-fade-in items-center gap-2.5 rounded-xl bg-brand-soft px-4 py-3 text-sm font-semibold text-primary">
                <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin motion-reduce:animate-none" />
                {/* The quick check's Try again also updates the result, but there is no reply to check then. */}
                {chat.updateKind === "reply" ? "Checking the reply…" : "Reviewing the message again…"}
              </p>
            )}
          </div>

          {/* While the reply is checked the old result stays, dimmed and out of reach: edits made now would be lost. */}
          <div
            aria-busy={chat.updating || undefined}
            inert={chat.updating}
            className={cn("space-y-5 transition-opacity duration-300 motion-reduce:transition-none", chat.updating && "opacity-60")}
          >
            {(result.notice !== null || retryError !== null) && (
              <div className="flex animate-pop flex-wrap items-center justify-between gap-3 rounded-xl border border-unclear/20 bg-unclear-bg px-4 py-3 text-sm text-ink">
                {result.notice !== null && (
                  <p className="flex min-w-0 flex-1 basis-56 items-start gap-2.5 break-words">
                    <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-unclear" />
                    <span className="min-w-0">{result.notice}</span>
                  </p>
                )}
                {result.mode === "quick" && (
                  <Button
                    id={RETRY_ID}
                    type="button"
                    variant="outline"
                    onClick={() => ask("retry")}
                    className="min-h-11 gap-2 rounded-xl bg-card px-4 text-sm transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <RotateCcw aria-hidden="true" className="size-4" />
                    Try again
                  </Button>
                )}
                {retryError !== null && (
                  <p
                    role="alert"
                    className="flex basis-full items-start gap-2 rounded-xl border border-destructive/40 bg-card px-3.5 py-2.5 leading-6 break-words text-ink"
                  >
                    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
                    <span className="min-w-0">{retryError}</span>
                  </p>
                )}
              </div>
            )}
            {confirming === "retry" && (
              <DiscardConfirm action="Try again" onConfirm={retryNow} onCancel={() => keepEditing(RETRY_ID)} />
            )}

            <VerdictCard
              chat={chat}
              onShowQuestions={() => showTab("questions")}
              onShowBrief={() => showTab("brief")}
              onAddReply={() => openReply("center")}
            />

            <SummaryLine summary={result.summary} answered={answeredIds.size} />
            <ReceiptLine receipt={result.receipt} />

            <Tabs value={chat.tab} onValueChange={(value) => onTab(value as ResultTab)} className="min-w-0 gap-4">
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
                    className="grid min-w-6 place-items-center rounded-xl bg-brand-soft px-1.5 text-sm leading-6 font-semibold text-primary tabular-nums"
                  >
                    {draft.questions.length}
                  </span>
                </TabsTrigger>
              </TabsList>
              <CopyBar draft={draft} followUp={chat.turns.length > 1} />
              <TabsContent value="review" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
                <ReviewTab
                  points={result.points}
                  highlightedIds={highlightedIds}
                  answeredIds={answeredIds}
                  flashPointId={flash?.kind === "point" ? flash.id : null}
                  onQuoteClick={showHighlight}
                />
              </TabsContent>
              <TabsContent value="brief" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
                <BriefTab draft={draft} dispatch={onDraft} />
              </TabsContent>
              <TabsContent value="questions" className="animate-fade-in rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
                <QuestionsTab draft={draft} dispatch={onDraft} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </Panel>
    </>
  );
}
