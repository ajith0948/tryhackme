"use client";

import { HelpCircle, Lightbulb, MessageSquareText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { AccountButton } from "@/components/account/account-button";
import { Brand } from "@/components/brand";
import { ChatList, chatRowId } from "@/components/chat-list";
import { CHAT_PICKER_ID, ChatPicker } from "@/components/chat-picker";
import { HIDE_UNTIL_READY, useAsksForAbout } from "@/components/first-page";
import { InfoPage } from "@/components/info-page";
import { ReviewApp } from "@/components/review-app";
import { SaveNote, saveProblem } from "@/components/save-note";
import type { LoginMethods } from "@/lib/account-types";
import { chatTitle, type Chat } from "@/lib/chats";
import { newId } from "@/lib/draft";
import { useAccount } from "@/lib/use-account";
import { useChats } from "@/lib/use-chats";
import { usePart } from "@/lib/use-part";
import { useSavedChats } from "@/lib/use-saved-chats";
import { cn } from "@/lib/utils";

export type PageId = "workspace" | "how" | "about";

const NAV: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: "workspace", label: "Review a message", icon: MessageSquareText },
  { id: "how", label: "How it works", icon: Lightbulb },
  { id: "about", label: "About BriefReady", icon: HelpCircle },
];

/** How long "Chat deleted" stays, so there is time to press Undo. */
const UNDO_MS = 8000;

const loadAbout = () => import("@/components/about");

interface AppShellProps {
  /** All false while the keys are missing: everyone is a guest then. */
  methods: LoginMethods;
  redisOn: boolean;
}

/** The sidebar with the chats, the mobile menu and the three pages. The review page stays mounted, so nothing typed is lost. */
export function AppShell({ methods, redisOn }: AppShellProps) {
  const loginOn = methods.email || methods.google || methods.github;
  const account = useAccount(loginOn);
  // Needed on one page only, so it comes after the review page is ready, and is there before anyone clicks.
  const about = usePart(true, loadAbout);
  // null until the first click: then the address decides (/?page=about), and it is the workspace otherwise.
  const [chosen, setChosen] = useState<PageId | null>(null);
  const asksForAbout = useAsksForAbout();
  const page: PageId = chosen ?? (asksForAbout ? "about" : "workspace");
  const { chats, active, dispatch, send, state } = useChats();
  const userId = account.user?.id ?? null;
  const { status: saveStatus, saveNow } = useSavedChats({ userId, state, dispatch });
  // Only New chat puts the cursor in the box of the chat it opens. Opening a chat from the list leaves focus there.
  const [focusPaste, setFocusPaste] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const main = useRef<HTMLElement>(null);

  // A save was refused because the login is gone. Ask who is logged in: nobody, and then the chats leave the screen.
  const { refresh } = account;
  useEffect(() => {
    if (saveStatus !== "signed-out") return;
    refresh();
    toast("You were logged out", { description: "Log in to see your chats again.", duration: UNDO_MS });
  }, [saveStatus, refresh]);

  // Undo must not bring one person's chat back after they log out.
  const undoToasts = useRef<(string | number)[]>([]);
  // The line for screen readers must not keep a chat's name either.
  useEffect(() => {
    const open = undoToasts.current;
    if (userId === null) return;
    return () => {
      open.splice(0).forEach((id) => toast.dismiss(id));
      setAnnouncement("");
    };
  }, [userId]);

  function setPage(next: PageId) {
    setChosen(next);
    // "?page=about" has done its job. Left there, refreshing the review page would open About.
    if (window.location.search !== "") window.history.replaceState(null, "", window.location.pathname);
  }

  function go(next: PageId) {
    setPage(next);
    window.scrollTo({ top: 0 });
    // Move keyboard and screen reader users to the new page.
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }

  /** The account button and "Log in to keep them". */
  function openAccount() {
    setPage("about");
    setCardAsked((times) => times + 1);
  }

  // Brings the login card into view once it is drawn. It is further down the page on a phone.
  const [cardAsked, setCardAsked] = useState(0);
  useEffect(() => {
    if (cardAsked === 0 || !about) return;
    const card = document.getElementById(about.LOGIN_CARD_ID);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "start" });
  }, [cardAsked, about]);

  // A link from a reset email opens /?page=about#login-card: the card is then shown first, not the Email box far below.
  useEffect(() => {
    if (!about || !asksForAbout || window.location.hash !== "#login-card") return;
    const card = document.getElementById(about.LOGIN_CARD_ID);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "start" });
  }, [about, asksForAbout]);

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
    // Undo opens the chat again only if it was the open one.
    const wasActive = chat.id === active.id;
    dispatch({ type: "remove", id: chat.id, fallbackId: newId() });
    setFocusPaste(false);
    const id = toast("Chat deleted", {
      description: chatTitle(chat),
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => restoreChat(chat, index, wasActive) },
    });
    undoToasts.current.push(id);
  }

  function restoreChat(chat: Chat, index: number, wasActive: boolean) {
    dispatch({ type: "restore", chat, index, wasActive });
    setFocusPaste(false);
    announce(`Restored ${chatTitle(chat)}`);
    // The Undo button is about to go: put focus on the chat that came back (its row, or the Chat select on a phone).
    requestAnimationFrame(() => {
      // The sidebar's row is in the page even on a phone (only hidden), so no row means the chat was deleted again,
      // or the page is gone. Then there is nothing to focus.
      const row = document.getElementById(chatRowId(chat.id));
      if (!row) return;
      // Sonner gives focus back to whatever had it before the toast (another chat's row, or Delete this chat), and it
      // does so when focus leaves the toast. Leave the toast first, so that happens now and our focus comes last.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      const target = row.getClientRects().length > 0 ? row : document.getElementById(CHAT_PICKER_ID);
      target?.focus();
    });
  }

  const problem = saveProblem(saveStatus);

  return (
    <div className={cn("flex min-h-screen", chosen === null && !asksForAbout && HIDE_UNTIL_READY)}>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r bg-card px-4 pt-8 pb-5 md:flex lg:w-72">
        <Brand />
        <ChatList
          chats={chats}
          currentId={page === "workspace" ? active.id : null}
          onNew={newChat}
          onOpen={openChat}
          onDelete={deleteChat}
        />

        <p className="mt-5 shrink-0 px-3 text-sm font-semibold text-muted-foreground">Menu</p>
        <nav aria-label="Main" className="mt-1.5 flex shrink-0 flex-col gap-1">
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

        <div className="mt-4 shrink-0 border-t pt-4">
          <SaveNote status={saveStatus} onLogIn={loginOn ? openAccount : undefined} className="px-3" />
          {loginOn && (
            <div className="mt-3">
              <AccountButton account={account} onOpen={openAccount} />
            </div>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex flex-col gap-3 border-b bg-card px-5 py-4 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <Brand />
            {loginOn && <AccountButton account={account} onOpen={openAccount} compact />}
          </div>
          <nav aria-label="Main" className="flex flex-wrap gap-2">
            {NAV.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? "page" : undefined}
                onClick={() => go(id)}
                className={cn(
                  "min-h-11 flex-auto rounded-full px-3 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  page === id ? "bg-brand-soft text-primary" : "bg-panel text-muted-foreground",
                )}
              >
                {label === "Review a message" ? "Workspace" : label === "About BriefReady" ? "About" : label}
              </button>
            ))}
          </nav>
          {page === "workspace" && (
            <ChatPicker
              chats={chats}
              activeId={active.id}
              onNew={newChat}
              onOpen={openChat}
              onDelete={deleteChat}
              loggedIn={userId !== null}
            />
          )}
          {/* There is no sidebar here, so someone who is logged in sees where their chats are under the picker. */}
          {page === "workspace" && userId !== null && <SaveNote status={saveStatus} className="px-1" />}
        </header>

        <main ref={main} tabIndex={-1} className="mx-auto w-full max-w-[1500px] px-5 py-8 outline-none md:px-[5%] md:py-14">
          <div hidden={page !== "workspace"}>
            <ReviewApp
              key={active.id}
              chat={active}
              dispatch={dispatch}
              send={send}
              focusPaste={focusPaste}
              visible={page === "workspace"}
              loggedIn={userId !== null}
            />
          </div>
          {page === "how" && <InfoPage onStart={() => go("workspace")} />}
          {page === "about" && about && (
            <about.About
              methods={methods}
              account={account}
              saveProblem={problem}
              saveNow={saveNow}
              accountsOn={loginOn}
              redisOn={redisOn}
              onStart={() => go("workspace")}
              onHow={() => go("how")}
            />
          )}
        </main>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
      {/* Saving… and Saved come and go with every edit, so only a problem is read out. */}
      <p role="status" className="sr-only">
        {problem}
      </p>
    </div>
  );
}
