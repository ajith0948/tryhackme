"use client";

import { useReducer } from "react";
import { quickScan } from "@/plug/client";
import { chatInput, chatsReducer, initialChats, requestText, type Chat, type SendKind } from "@/lib/chats";
import { newId } from "@/lib/draft";
import { requestReview } from "@/lib/review-client";

/** All chats, and a way to send one for review. Reviews keep running while the user looks at another chat. */
export function useChats() {
  const [state, dispatch] = useReducer(chatsReducer, undefined, initialChats);

  async function send(chat: Chat, kind: SendKind) {
    if (kind === "reply" && chat.reply.trim() === "") return;
    const text = requestText(chat, kind);
    const token = newId();
    dispatch({ type: "send", id: chat.id, token, kind });
    const speakers = quickScan(chat.text.trim()).speakers ?? [];
    const outcome = await requestReview(text, fetch, chatInput(chat, kind, speakers));
    dispatch({ type: "answer", id: chat.id, token, outcome });
  }

  const active = state.chats.find((chat) => chat.id === state.activeId) ?? state.chats[0];
  // `state` is what useSavedChats needs (the chats and which is open).
  return { chats: state.chats, active, dispatch, send, state };
}
