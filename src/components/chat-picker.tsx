"use client";

import { Plus, Trash2 } from "lucide-react";
import { chatStatusLine, chatTitle, type Chat } from "@/lib/chats";

export const CHAT_PICKER_ID = "chat-picker";
const STATUS_ID = "chat-picker-status";

interface ChatPickerProps {
  chats: Chat[];
  activeId: string;
  onNew(): void;
  onOpen(chat: Chat): void;
  onDelete(chat: Chat): void;
  /** Logged in: the other chats are inside the select, so the line under it says so. */
  loggedIn?: boolean;
}

/** "{title} · {status}", with a dot in front when a result came in that the user has not seen. */
function optionText(chat: Chat): string {
  const status = chatStatusLine(chat);
  const text = status === "" ? chatTitle(chat) : `${chatTitle(chat)} · ${status}`;
  return chat.round > chat.seenRound ? `• ${text}` : text;
}

/**
 * On a phone there is no sidebar. The Chat select gets a whole row, so the title has room, with the open chat's
 * status under it. New chat and Delete this chat sit on the row below.
 */
export function ChatPicker({ chats, activeId, onNew, onOpen, onDelete, loggedIn = false }: ChatPickerProps) {
  const active = chats.find((chat) => chat.id === activeId);
  const status = active ? chatStatusLine(active) : "";
  // On a phone an empty chat looks like the only chat. Say where the saved ones are.
  const others = chats.length - 1;
  const line =
    loggedIn && status === "Empty" && others > 0
      ? `Empty. ${others} more ${others === 1 ? "chat" : "chats"} in this list.`
      : status;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor={CHAT_PICKER_ID} className="mb-1 block px-1 text-sm font-medium text-ink">
          Chat
        </label>
        {/* 16px text, or phones zoom in when the select is tapped. */}
        <select
          id={CHAT_PICKER_ID}
          value={activeId}
          aria-describedby={status === "" ? undefined : STATUS_ID}
          onChange={(event) => {
            const chat = chats.find((other) => other.id === event.target.value);
            if (chat) onOpen(chat);
          }}
          className="block min-h-11 w-full min-w-0 truncate rounded-xl border border-input bg-card px-3 text-base text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring"
        >
          {chats.map((chat) => (
            <option key={chat.id} value={chat.id}>
              {optionText(chat)}
            </option>
          ))}
        </select>
        {status !== "" && (
          <p id={STATUS_ID} className="mt-1 truncate px-1 text-sm text-muted-foreground">
            {line}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onNew}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-soft px-3 text-sm font-semibold text-primary outline-none hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus aria-hidden="true" className="size-4" />
          New chat
        </button>
        <button
          type="button"
          aria-label="Delete this chat"
          onClick={() => active && onDelete(active)}
          className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border bg-card px-4 text-sm font-semibold text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Trash2 aria-hidden="true" className="size-4" />
          Delete
        </button>
      </div>
    </div>
  );
}
