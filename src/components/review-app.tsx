"use client";

import { RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type Dispatch } from "react";
import { EmptyResults } from "@/components/empty-results";
import { LoadingView } from "@/components/loading-view";
import { PasteBox } from "@/components/paste-box";
import { ResultView } from "@/components/result-view";
import type { ReviewResult } from "@/contract";
import type { Chat, ChatsAction, SendKind } from "@/lib/chats";
import type { Draft } from "@/lib/draft";

interface ReviewAppProps {
  /** The open chat. Everything on this page is read from it, so switching chats loses nothing. */
  chat: Chat;
  dispatch: Dispatch<ChatsAction>;
  send(chat: Chat, kind: SendKind): void;
  /** Put the cursor in the paste box when it appears (after New chat). */
  focusPaste: boolean;
  /**
   * False while another page (How it works, About) is shown. This page stays mounted but hidden, so a result that
   * arrives meanwhile is announced and marked seen only when the page is shown again.
   */
  visible?: boolean;
  /** Logged in: chats are stored, so the privacy note must say so. */
  loggedIn?: boolean;
}

type DoneChat = Chat & { result: ReviewResult; draft: Draft };

function isDone(chat: Chat): chat is DoneChat {
  return chat.status === "done" && chat.result !== null && chat.draft !== null;
}

/** The workspace page for one chat: a heading, then two cards side by side (one column on a phone). */
export function ReviewApp({ chat, dispatch, send, focusPaste, visible = true, loggedIn = false }: ReviewAppProps) {
  const { id } = chat;
  // After "Start again" the cursor goes back into the box. On the first visit it must not, or phones open the keyboard.
  const [startedAgain, setStartedAgain] = useState(false);
  const tryAgain = useRef<HTMLButtonElement>(null);

  // A failure moves focus to Try again. If the user is outside the page (the chat list, the menu), focus stays there,
  // so a failed chat opened from the list does not take it.
  useEffect(() => {
    if (chat.status !== "failed") return;
    const button = tryAgain.current;
    const focused = document.activeElement;
    const main = button?.closest("main");
    if (!main || !focused || focused === document.body || main.contains(focused)) button?.focus();
  }, [chat.status]);

  function review() {
    send(chat, "first");
    window.scrollTo({ top: 0 });
  }

  function startAgain() {
    dispatch({ type: "startAgain", id });
    setStartedAgain(true);
    window.scrollTo({ top: 0 });
  }

  const markSeen = useCallback(() => dispatch({ type: "seen", id }), [dispatch, id]);

  return (
    <>
      <div className="mb-8 flex animate-fade-up flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-[#5d7299]">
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
        {chat.status === "failed" && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 lg:col-span-2"
          >
            <p className="flex min-w-0 items-start gap-2 break-words text-ink">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
              <span className="min-w-0">{chat.error}</span>
            </p>
            <button
              ref={tryAgain}
              type="button"
              onClick={review}
              className="flex min-h-11 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-semibold text-primary outline-none hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Try again
            </button>
          </div>
        )}
        {(chat.status === "editing" || chat.status === "failed") && (
          <>
            <PasteBox
              text={chat.text}
              onChange={(text) => dispatch({ type: "setText", id, text })}
              onReview={review}
              autoFocus={(focusPaste || startedAgain) && chat.status === "editing"}
              saved={loggedIn}
            />
            <EmptyResults />
          </>
        )}
        {chat.status === "working" && <LoadingView text={chat.text} />}
        {isDone(chat) && (
          <ResultView
            key={`${chat.id}:${chat.round}`}
            chat={chat}
            visible={visible}
            onDraft={(action) => dispatch({ type: "draft", id, action })}
            onTab={(tab) => dispatch({ type: "setTab", id, tab })}
            onReplyChange={(text) => dispatch({ type: "setReply", id, text })}
            onSendReply={() => send(chat, "reply")}
            onSeen={markSeen}
            onStartAgain={startAgain}
            onRetry={() => send(chat, "again")}
          />
        )}
      </div>

      <p className="mt-8 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-[#5d6c82]">
        <span>Clearer conversations. Better projects.</span>
        <span>Made with care for the work you do</span>
      </p>
    </>
  );
}
