"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { ChatList, chatRowId } from "@/components/chat-list";
import { DeleteAccountDialog } from "@/components/account/delete-account-dialog";
import { ProfileMenu } from "@/components/account/profile-menu";
import { ReviewApp } from "@/components/review-app";
import { GuestNote } from "@/components/account/guest-note";
import { SaveNote, saveProblem } from "@/components/save-note";
import { chatTitle, type Chat } from "@/lib/chats";
import { newId } from "@/lib/draft";
import { useAccount } from "@/lib/use-account";
import { useChats } from "@/lib/use-chats";
import { useSavedChats } from "@/lib/use-saved-chats";

/** How long "Chat deleted" stays, so there is time to press Undo. */
const UNDO_MS = 8000;

/**
 * The ChatGPT-like app: a sidebar with the chats and the profile, and one centred column for the review.
 * `guest`: nobody is logged in. The review works the same, but the chats stay in this tab only.
 */
export function AppShell({ guest = false }: { guest?: boolean }) {
  const account = useAccount(!guest);
  const { chats, active, dispatch, send, state } = useChats();
  const userId = account.user?.id ?? null;
  const { status: saveStatus, saveNow } = useSavedChats({ userId, state, dispatch });
  // Only New chat puts the cursor in the box of the chat it opens. Opening a chat from the list leaves focus there.
  const [focusPaste, setFocusPaste] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const main = useRef<HTMLElement>(null);
  // Set while Log out or Delete account runs, so the "session ended" redirect to /login does not beat the one to /.
  const leaving = useRef(false);

  // Logged out in another tab: the chats must leave the screen. Only the server can say so (a failed check keeps the person).
  const { loading, user, refresh } = account;
  useEffect(() => {
    if (!guest && !loading && user === null && !leaving.current) window.location.replace("/login");
  }, [guest, loading, user]);

  // A save was refused because the login is gone. Ask who is logged in: nobody, and then the chats leave the screen.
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

  async function logOut() {
    leaving.current = true;
    await saveNow();
    const client = await import("@/lib/account-client");
    await client.signOut();
    window.location.assign("/");
  }

  function newChat() {
    dispatch({ type: "new", id: newId() });
    setFocusPaste(true);
    setDrawerOpen(false);
    window.scrollTo({ top: 0 });
    // A new box takes the cursor itself. If the empty chat was already open, its box is not new, so help it.
    requestAnimationFrame(() => document.getElementById("client-message")?.focus());
  }

  function openChat(chat: Chat) {
    setDrawerOpen(false);
    if (chat.id === active.id) return;
    dispatch({ type: "open", id: chat.id });
    setFocusPaste(false);
    window.scrollTo({ top: 0 });
    // Focus stays on the list, so say what changed.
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
    // The Undo button is about to go: put focus on the chat that came back, in the sidebar or in the open drawer.
    requestAnimationFrame(() => {
      const row = [...document.querySelectorAll<HTMLElement>(`[id="${chatRowId(chat.id)}"]`)].find(
        (candidate) => candidate.getClientRects().length > 0,
      );
      if (!row) return;
      // Sonner gives focus back to whatever had it before the toast when focus leaves it. Leave the toast first.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      row.focus();
    });
  }

  /** Says something to screen readers. The same words twice in a row are still read. */
  function announce(message: string) {
    setAnnouncement((last) => (last === message ? `${message} ` : message));
  }

  const problem = saveProblem(saveStatus);

  // The list and the profile are the same on a laptop (sidebar) and on a phone (drawer).
  const sidebar = (onOpen: (chat: Chat) => void) => (
    <>
      <Brand />
      <ChatList
        chats={chats}
        currentId={active.id}
        onNew={newChat}
        onOpen={onOpen}
        onDelete={deleteChat}
      />
      <div className="mt-4 shrink-0 border-t border-hairline pt-4">
        {guest ? (
          <GuestNote />
        ) : (
          <>
            <SaveNote status={saveStatus} className="px-2" />
            <div className="mt-3">
              <ProfileMenu account={account} onLogOut={logOut} onDelete={() => setDeleting(true)} />
            </div>
          </>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 flex-col overflow-hidden border-r border-hairline bg-panel px-3 pt-6 pb-4 md:flex">
        {sidebar(openChat)}
      </aside>

      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-hairline bg-background/90 px-4 py-3 backdrop-blur md:hidden">
            <Dialog.Trigger
              aria-label="Open your chats"
              className="grid size-11 place-items-center rounded-lg text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Menu aria-hidden="true" className="size-5" />
            </Dialog.Trigger>
            <Brand />
            <button
              type="button"
              aria-label="New chat"
              onClick={newChat}
              className="grid size-11 place-items-center rounded-lg text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus aria-hidden="true" className="size-5" />
            </button>
          </header>

          <main ref={main} tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 outline-none md:py-12">
            <ReviewApp key={active.id} chat={active} dispatch={dispatch} send={send} focusPaste={focusPaste} loggedIn={!guest} />
          </main>
        </div>

        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-ink/30 md:hidden" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col overflow-y-auto border-r border-hairline bg-panel px-3 pt-5 pb-4 shadow-lift outline-none md:hidden">
            <Dialog.Title className="sr-only">Your chats</Dialog.Title>
            {sidebar(openChat)}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {user && <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} hasPassword={user.hasPassword} onDeleting={(now) => (leaving.current = now)} />}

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
