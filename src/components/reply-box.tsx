"use client";

import { ArrowUp, LoaderCircle, TriangleAlert } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { DiscardConfirm } from "@/components/discard-confirm";
import { MAX_CHARS } from "@/contract";
import { quickScan } from "@/plug/client";
import { replyFits, requestText, type Chat } from "@/lib/chats";
import type { Draft } from "@/lib/draft";
import { cn } from "@/lib/utils";
import { looksLikeAnswer } from "@/lib/verdict-words";

interface ReplyBoxProps {
  chat: Chat & { draft: Draft };
  onChange(text: string): void;
  /** Only called when the reply is ready to check. */
  onSend(): void;
}

const BUTTON_ID = "reply-submit";
/** The character count shows only near the limit, so the box stays calm. */
const SHOW_COUNT_FROM = 0.8;

/**
 * "Client replied?": a chat-style typing bar, always at the bottom of the review. Paste the client's answers and
 * the whole conversation is reviewed again. Its notes and questions sit just above the bar.
 */
export function ReplyBox({ chat, onChange, onSend }: ReplyBoxProps) {
  const [confirming, setConfirming] = useState(false);
  const { reply, updating, updateError, updateKind } = chat;
  const checking = updating && updateKind === "reply";
  // A failed Try again shows its message beside the Try again button, not here.
  const replyError = updateKind === "reply" ? updateError : null;
  const scan = quickScan(reply);
  const empty = reply.trim() === "";
  const tooLong = !empty && !replyFits(chat);
  const answer = looksLikeAnswer(reply);
  const notAnAnswer = !empty && !scan.looksLikeThread && !answer;
  const ready = !empty && !tooLong && !scan.looksLikeThread && answer;
  // What is left of MAX_CHARS once the earlier messages and the blank line before the reply are counted.
  const room = Math.max(0, MAX_CHARS - requestText({ ...chat, reply: "" }, "reply").length);
  const used = reply.trim().length;
  const showCount = tooLong || used >= room * SHOW_COUNT_FROM;
  // Each word once, in the client's first spelling of it.
  const vagueWords = [...new Map(scan.vague.map((hit) => [hit.word.toLowerCase(), hit.word])).values()];
  const hasNotes = vagueWords.length > 0 || scan.looksLikeThread || notAnAnswer || tooLong;

  function send() {
    if (!ready || updating || confirming) return;
    if (chat.draft.edited) setConfirming(true);
    else onSend();
  }

  function sendOnCtrlEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    send();
  }

  /** Close the question and put keyboard focus back on the button, which stays on the page while the reply is checked. */
  function closeConfirm(then?: () => void) {
    setConfirming(false);
    then?.();
    requestAnimationFrame(() => document.getElementById(BUTTON_ID)?.focus());
  }

  return (
    <div className="mx-auto w-full">
      {/* Always on the page, so screen readers announce a note when it appears. It takes no space while empty. */}
      <div className={cn("flex items-start justify-between gap-3 text-sm", (hasNotes || showCount) && "mb-2")}>
        <div id="reply-notes" aria-live="polite" className="min-w-0 space-y-1.5 break-words">
          {vagueWords.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-unclear">
              <span>Vague words:</span>
              {vagueWords.map((word, index) => (
                <span key={word} className="animate-pop rounded-xl bg-unclear-bg px-2.5 py-0.5 font-semibold motion-reduce:animate-none">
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
          {notAnAnswer && <p className="text-unclear">This doesn&apos;t look like an answer yet.</p>}
          {tooLong && (
            <p className="text-destructive">
              Together with the earlier messages this is too long. Trim the reply to the answers.
            </p>
          )}
        </div>
        {showCount && (
          <p className={cn("shrink-0 tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")}>
            {used.toLocaleString("en-US")}/{room.toLocaleString("en-US")}
          </p>
        )}
      </div>

      {replyError !== null && (
        <p
          role="alert"
          className="mb-2 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 text-sm leading-6 text-ink"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span className="min-w-0 break-words">{replyError}</span>
        </p>
      )}

      {confirming && (
        <div className="mb-2">
          <DiscardConfirm
            action="Update review"
            // Sends only a reply that is still ready, exactly like the button.
            onConfirm={() =>
              closeConfirm(() => {
                if (ready && !updating) onSend();
              })
            }
            onCancel={() => closeConfirm()}
          />
        </div>
      )}

      {/* The composer, as in the paste box: one rounded card, the text and the round send button inside. */}
      <div className="rounded-3xl border bg-card shadow-panel transition-shadow focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
        <label htmlFor="reply-box" className="sr-only">
          Client replied?
        </label>
        <div className="flex items-end">
          <textarea
            id="reply-box"
            rows={1}
            value={reply}
            // Nothing changes while the reply is checked, or while "Your edits will be lost" waits for an answer.
            readOnly={updating || confirming}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={sendOnCtrlEnter}
            placeholder="Client replied? Paste it here"
            aria-describedby="reply-hint reply-notes"
            aria-invalid={tooLong || undefined}
            className={cn(
              "block min-h-12 max-h-48 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-5 py-3 text-base leading-6 text-ink outline-none [field-sizing:content] placeholder:text-[#627187]",
              updating && "cursor-wait opacity-70",
            )}
          />
          <div className="p-1">
            <button
              id={BUTTON_ID}
              type="button"
              title="Update review"
              onClick={send}
              // While the reply is checked the button stays focusable, so keyboard focus is not lost.
              // While "Your edits will be lost" asks, the question has its own Update review button, so this one is hidden.
              disabled={(!ready && !updating) || confirming}
              aria-disabled={updating || undefined}
              aria-hidden={confirming || undefined}
              className={cn(
                "grid size-10 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_6px_16px_rgb(47_107_223/0.28)] outline-none transition-all",
                "hover:brightness-110 focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none",
                "disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none",
                updating && "cursor-wait opacity-80 shadow-none",
              )}
            >
              {checking ? (
                <>
                  <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
                  <span className="sr-only">Checking the reply…</span>
                </>
              ) : (
                <>
                  <ArrowUp aria-hidden="true" className="size-5" />
                  <span className="sr-only">Update review</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <p id="reply-hint" className="mt-2 text-center text-xs text-muted-foreground">
        Paste their answers in full sentences. We check them together with the first message.
      </p>
    </div>
  );
}
