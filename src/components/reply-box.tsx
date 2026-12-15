"use client";

import { LoaderCircle, MessageSquareReply, RefreshCw, TriangleAlert } from "lucide-react";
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
  /** The user opened the box (with its own button, or the verdict's "Add the client's reply"). */
  open: boolean;
  onOpen(): void;
  onChange(text: string): void;
  /** Only called when the reply is ready to check. */
  onSend(): void;
}

const BUTTON_ID = "reply-submit";
export const REPLY_OPEN_ID = "reply-open";
/** The character count shows only near the limit, so the box stays calm. */
const SHOW_COUNT_FROM = 0.8;

/** Must the reply box be open? Yes once opened, and whenever it holds a reply, a reply is checked, or one failed. */
export function replyBoxShown(chat: Chat, open: boolean): boolean {
  const replyRunning = chat.updateKind === "reply" && (chat.updating || chat.updateError !== null);
  return open || chat.reply.trim() !== "" || replyRunning;
}

/**
 * "Client replied?": paste the client's answers, and the whole conversation is reviewed again. Until the user
 * needs it, it is one small button, so the verdict stays near the top on a phone.
 */
export function ReplyBox({ chat, open, onOpen, onChange, onSend }: ReplyBoxProps) {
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

  if (!replyBoxShown(chat, open)) {
    return (
      <button
        id={REPLY_OPEN_ID}
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand/40 bg-brand-soft/50 px-4 py-2.5 text-sm font-semibold text-primary outline-none transition-colors hover:border-brand/70 hover:bg-brand-soft focus-visible:ring-4 focus-visible:ring-brand/30 motion-reduce:transition-none"
      >
        <MessageSquareReply aria-hidden="true" className="size-4 shrink-0" />
        Client replied? Add their reply
      </button>
    );
  }

  function send() {
    if (!ready || updating) return;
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
    <div className="animate-fade-in space-y-3 rounded-xl border border-brand/15 bg-brand-soft/40 p-4 motion-reduce:animate-none">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand shadow-sm">
          <MessageSquareReply className="size-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor="reply-box" className="block text-base leading-tight font-semibold text-ink">
            Client replied?
          </label>
          <p id="reply-hint" className="mt-1 text-sm leading-6 text-muted-foreground">
            Paste their answers. We check them together with the first message.
          </p>
          <p id="reply-tip" className="text-sm leading-6 text-muted-foreground">
            Tip: answers in full sentences work best.
          </p>
        </div>
      </div>

      <textarea
        id="reply-box"
        value={reply}
        // Nothing changes while the reply is checked, or while "Your edits will be lost" waits for an answer.
        readOnly={updating || confirming}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={sendOnCtrlEnter}
        placeholder="Paste the client's reply here"
        aria-describedby="reply-hint reply-tip reply-notes"
        aria-invalid={tooLong || undefined}
        className={cn(
          "block max-h-80 min-h-32 w-full lg:max-h-48 resize-y rounded-xl border bg-[#fcfdff] p-3.5 text-base leading-7 text-[#3d4a5e] transition-[box-shadow,opacity] outline-none [field-sizing:content] placeholder:text-[#627187]",
          "focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15",
          tooLong && "border-destructive",
          updating && "cursor-wait opacity-70",
        )}
      />

      <div className="flex items-start justify-between gap-3 text-sm">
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
          className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3.5 py-2.5 text-sm leading-6 text-ink"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span className="min-w-0 break-words">{replyError}</span>
        </p>
      )}

      {confirming ? (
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
      ) : (
        <button
          id={BUTTON_ID}
          type="button"
          onClick={send}
          // While the reply is checked the button stays focusable, so keyboard focus is not lost.
          disabled={!ready && !updating}
          aria-disabled={updating || undefined}
          className={cn(
            "flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_6px_16px_rgb(47_107_223/0.24)] outline-none transition-all sm:w-auto",
            "hover:-translate-y-0.5 hover:shadow-[0_10px_22px_rgb(47_107_223/0.3)] focus-visible:ring-4 focus-visible:ring-brand/30 active:translate-y-0 motion-reduce:transform-none",
            "disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none",
            updating && "translate-y-0 cursor-wait opacity-80 shadow-none hover:translate-y-0 hover:shadow-none",
          )}
        >
          {checking ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              Checking the reply…
            </>
          ) : (
            <>
              <RefreshCw aria-hidden="true" className="size-4" />
              Update review
            </>
          )}
        </button>
      )}
    </div>
  );
}
