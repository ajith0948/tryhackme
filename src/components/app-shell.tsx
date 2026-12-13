"use client";

import { HelpCircle, Lightbulb, MessageSquareText, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { ChatList, chatRowId } from "@/components/chat-list";
import { CHAT_PICKER_ID, ChatPicker } from "@/components/chat-picker";
import { InfoPage } from "@/components/info-page";
import { ReviewApp } from "@/components/review-app";
import { chatTitle, type Chat } from "@/lib/chats";
import { newId } from "@/lib/draft";
import { useChats } from "@/lib/use-chats";
import { cn } from "@/lib/utils";

export type PageId = "workspace" | "how" | "about";

const NAV: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: "workspace", label: "Review a message", icon: MessageSquareText },
  { id: "how", label: "How it works", icon: Lightbulb },
  { id: "about", label: "About BriefReady", icon: HelpCircle },
];

/** How long "Chat deleted" stays, so there is time to press Undo. */
const UNDO_MS = 8000;

/** The sidebar with the chats, the mobile menu and the three pages. The review page stays mounted, so nothing typed is lost. */
export function AppShell() {
  const [page, setPage] = useState<PageId>("workspace");
  const { chats, active, dispatch, send } = useChats();
  // Only New chat puts the cursor in the box of the chat it opens. Opening a chat from the list leaves focus there.
  const [focusPaste, setFocusPaste] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const main = useRef<HTMLElement>(null);

  function go(next: PageId) {
    setPage(next);
    window.scrollTo({ top: 0 });
    // Move keyboard and screen reader users to the new page.
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }

  /** Says something to screen readers. The same words twice in a row are still read. */
  function announce(message: string) {
    setAnnouncement((last) => (last === message ? `${message} ` : message));
  }

  function newChat() {
    dispatch({ type: "new", id: newId() });
    setFocusPaste(true);
    setPage("workspace");
    window.scrollTo({ top: 0 });
    // A new box takes the cursor itself. If the empty chat was already open, its box is not new, so help it.
    requestAnimationFrame(() => document.getElementById("client-message")?.focus());
  }

  function openChat(chat: Chat) {
    if (chat.id === active.id && page === "workspace") return;
    dispatch({ type: "open", id: chat.id });
    setFocusPaste(false);
    setPage("workspace");
    window.scrollTo({ top: 0 });
    // Focus stays on the list or the select, so say what changed.
    announce(`Opened ${chatTitle(chat)}`);
  }

  function deleteChat(chat: Chat) {
    const index = chats.findIndex((other) => other.id === chat.id);
    dispatch({ type: "remove", id: chat.id, fallbackId: newId() });
    setFocusPaste(false);
    toast("Chat deleted", {
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => restoreChat(chat, index) },
    });
  }

  function restoreChat(chat: Chat, index: number) {
    dispatch({ type: "restore", chat, index });
    setFocusPaste(false);
    announce(`Restored ${chatTitle(chat)}`);
    // The toast's Undo button is gone: put focus on the chat that came back (its row, or the select on a phone).
    requestAnimationFrame(() => {
      const row = document.getElementById(chatRowId(chat.id));
      row?.focus();
      if (!row || document.activeElement !== row) document.getElementById(CHAT_PICKER_ID)?.focus();
    });
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r bg-card px-4 pt-8 pb-5 md:flex">
        <Brand />
        <ChatList
          chats={chats}
          currentId={page === "workspace" ? active.id : null}
          onNew={newChat}
          onOpen={openChat}
          onDelete={deleteChat}
        />

        <p className="mt-6 px-3 text-xs font-bold tracking-[0.14em] text-[#5d6c82]">MENU</p>
        <nav aria-label="Main" className="mt-3 flex flex-col gap-1.5">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? "page" : undefined}
              onClick={() => go(id)}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                page === id ? "bg-brand-soft font-semibold text-primary" : "text-muted-foreground hover:bg-panel hover:text-ink",
              )}
            >
              <Icon aria-hidden="true" className="size-[18px]" />
              {label}
            </button>
          ))}
        </nav>

        <div className="mt-5 mb-5 shrink-0 rounded-2xl border border-brand/15 bg-brand-soft/70 p-4">
          <p className="flex items-center gap-2 text-sm leading-snug font-semibold text-ink">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-brand" />
            Chats stay in this tab.
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Nothing is saved, so refreshing the page clears them.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 border-t pt-4">
          <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">B</span>
          <p className="text-sm leading-tight font-semibold text-ink">
            BriefReady
            <small className="block text-sm font-normal text-muted-foreground">Made for better projects</small>
          </p>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-col gap-3 border-b bg-card px-5 py-4 md:hidden">
          <Brand />
          <nav aria-label="Main" className="grid grid-cols-3 gap-2">
            {NAV.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? "page" : undefined}
                onClick={() => go(id)}
                className={cn(
                  "min-h-11 rounded-full px-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  page === id ? "bg-brand-soft text-primary" : "bg-panel text-muted-foreground",
                )}
              >
                {label === "Review a message" ? "Workspace" : label === "About BriefReady" ? "About" : label}
              </button>
            ))}
          </nav>
          {page === "workspace" && (
            <ChatPicker chats={chats} activeId={active.id} onNew={newChat} onOpen={openChat} onDelete={deleteChat} />
          )}
        </header>

        <main ref={main} tabIndex={-1} className="mx-auto w-full max-w-[1500px] px-5 py-8 outline-none md:px-[5%] md:py-14">
          <div hidden={page !== "workspace"}>
            <ReviewApp key={active.id} chat={active} dispatch={dispatch} send={send} focusPaste={focusPaste} />
          </div>
          {page !== "workspace" && <InfoPage type={page} onStart={() => go("workspace")} onOther={go} />}
        </main>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
