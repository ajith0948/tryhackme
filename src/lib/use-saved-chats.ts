"use client";

import { useEffect, useMemo, useState, type Dispatch } from "react";
import type { ChatsAction, ChatsState } from "@/lib/chats";
import type { SaveStatus } from "@/lib/saved-chats-sync";
import { usePart } from "@/lib/use-part";

export type { SaveStatus };

const loadSync = () => import("@/lib/saved-chats-sync");

interface SavedChats {
  status: SaveStatus;
  /** Sends what is still waiting, and waits for it. Call it before logging out, or the last edit could be lost. */
  saveNow(): Promise<void>;
}

/**
 * Keeps a logged-in person's chats in their account: loads them after login, saves changes, deletes. A guest
 * (`userId` null) makes no request at all, and does not even download the code for it. The work is done by
 * SavedChatsSync, which is tested without React.
 */
export function useSavedChats({
  userId,
  state,
  dispatch,
}: {
  userId: string | null;
  state: ChatsState;
  dispatch: Dispatch<ChatsAction>;
}): SavedChats {
  const [status, setStatus] = useState<SaveStatus>("guest");
  const part = usePart(userId !== null, loadSync);
  const sync = useMemo(
    () =>
      part &&
      new part.SavedChatsSync({
        fetch: (url, init) => fetch(url, init),
        setTimeout: (run, ms) => setTimeout(run, ms),
        clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
        dispatch,
        onStatus: setStatus,
      }),
    [part, dispatch],
  );

  // The order matters: the person first, then the chats (a change of person clears the old person's chats).
  useEffect(() => {
    sync?.setUser(userId);
  }, [sync, userId]);

  useEffect(() => {
    sync?.update(state);
  }, [sync, state]);

  // When the tab is hidden or closed, send what is waiting instead of waiting out the delay.
  useEffect(() => {
    if (!sync) return;
    const flush = () => {
      if (document.visibilityState === "hidden") sync.flush();
    };
    const flushNow = () => sync.flush();
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flushNow);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flushNow);
    };
  }, [sync]);

  useEffect(() => () => sync?.dispose(), [sync]);

  return {
    // Logged in, but the code above is still on its way.
    status: userId !== null && !sync ? "loading" : status,
    saveNow: async () => sync?.settle(),
  };
}
