"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chatStatusLine, chatTitle, type Chat } from "@/lib/chats";
import { cn } from "@/lib/utils";

/** The id of a chat's row button, so focus can be moved to it. */
export function chatRowId(id: string): string {
  return `chat-row-${id}`;
}

interface ChatListProps {
  chats: Chat[];
  /** The chat open on the workspace page, or null while another page is shown. */
  currentId: string | null;
  onNew(): void;
  onOpen(chat: Chat): void;
  onDelete(chat: Chat): void;
}

/** The sidebar's New chat button and the list of chats, newest first. The list scrolls on its own when it is long. */
export function ChatList({ chats, currentId, onNew, onOpen, onDelete }: ChatListProps) {
  const newButton = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // True while some of the list is hidden below: a fade at the bottom then says "more below".
  const [moreBelow, setMoreBelow] = useState(false);
  // True once the list is scrolled down: a fade at the top then says "more above".
  const [moreAbove, setMoreAbove] = useState(false);

  useEffect(() => {
    const box = scroller.current;
    if (!box || !list.current) return;
    const check = () => {
      setMoreBelow(box.scrollTop + box.clientHeight < box.scrollHeight - 2);
      setMoreAbove(box.scrollTop > 2);
    };
    // Fires once at the start, then whenever the box or the list changes size (a chat added or deleted).
    const sizes = new ResizeObserver(check);
    sizes.observe(box);
    sizes.observe(list.current);
    box.addEventListener("scroll", check, { passive: true });
    return () => {
      sizes.disconnect();
      box.removeEventListener("scroll", check);
    };
  }, []);

  function remove(chat: Chat, index: number) {
    const rest = chats.filter((other) => other.id !== chat.id);
    const next = rest[Math.min(index, rest.length - 1)];
    onDelete(chat);
    // The row is gone, so keyboard focus moves to the chat now in its place, or to New chat when none is left.
    requestAnimationFrame(() => (next ? document.getElementById(chatRowId(next.id)) : newButton.current)?.focus());
  }

  return (
    <div className="mt-6 flex min-h-48 flex-1 flex-col">
      <button
        ref={newButton}
        type="button"
        onClick={onNew}
        className="flex min-h-11 w-full shrink-0 items-center gap-2.5 rounded-xl bg-brand-soft px-3 text-sm font-semibold text-primary outline-none transition-colors hover:bg-brand/15 hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus aria-hidden="true" className="size-[18px]" />
        New chat
      </button>

      {/* Names the list for screen readers, so it is real text: 14px, not a tiny caps label. */}
      <p id="chats-label" className="mt-5 px-3 text-sm font-semibold text-muted-foreground">
        Chats
      </p>
      <div className="relative mt-1.5 flex min-h-0 flex-1 flex-col">
        <nav ref={scroller} aria-labelledby="chats-label" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 py-1">
          <ul ref={list} className="flex flex-col gap-1">
            {chats.map((chat, index) => (
              <ChatRow
                key={chat.id}
                chat={chat}
                current={chat.id === currentId}
                onOpen={() => onOpen(chat)}
                onDelete={() => remove(chat, index)}
              />
            ))}
          </ul>
        </nav>
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-8 bg-linear-to-b from-card to-transparent transition-opacity",
            moreAbove ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent to-card transition-opacity",
            moreBelow ? "opacity-100" : "opacity-0",
          )}
        />
      </div>
    </div>
  );
}

interface ChatRowProps {
  chat: Chat;
  current: boolean;
  onOpen(): void;
  onDelete(): void;
}

function ChatRow({ chat, current, onOpen, onDelete }: ChatRowProps) {
  const title = chatTitle(chat);
  const status = chatStatusLine(chat);
  const busy = chat.status === "working" || chat.updating;
  const unseen = chat.round > chat.seenRound;

  return (
    <li className={cn("group relative rounded-xl transition-colors", current ? "bg-brand-soft" : "hover:bg-panel")}>
      <button
        id={chatRowId(chat.id)}
        type="button"
        aria-current={current ? "true" : undefined}
        onClick={onOpen}
        className={cn(
          "flex min-h-11 w-full min-w-0 flex-col justify-center rounded-xl py-2 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
          // The title gets the whole width. Room is kept for the delete button only while it shows.
          "pr-12 pointer-fine:pr-3 pointer-fine:group-focus-within:pr-12 pointer-fine:group-hover:pr-12",
        )}
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          <span title={title} className={cn("truncate text-sm", current ? "font-semibold text-primary" : "font-medium text-ink")}>
            {title}
          </span>
          {unseen && (
            <>
              <span aria-hidden="true" title="New result" className="size-2 shrink-0 animate-pop rounded-full bg-brand" />
              <span className="sr-only">, new result</span>
            </>
          )}
          {busy && (
            <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
          )}
        </span>
        {status !== "" && <span className="w-full truncate text-sm text-muted-foreground">{status}</span>}
      </button>
      <button
        type="button"
        aria-label={`Delete chat: ${title}`}
        onClick={onDelete}
        className={cn(
          "absolute inset-y-0 right-0 my-auto grid size-11 place-items-center rounded-xl text-muted-foreground outline-none transition-opacity hover:bg-card hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring",
          // With a mouse it shows on hover or focus. On touch screens there is no hover, so it always shows.
          "pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100",
        )}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}
