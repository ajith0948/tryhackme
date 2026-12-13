"use client";

import { Plus, Trash2 } from "lucide-react";
import { chatStatusLine, chatTitle, type Chat } from "@/lib/chats";

export const CHAT_PICKER_ID = "chat-picker";

interface ChatPickerProps {
  chats: Chat[];
  activeId: string;
  onNew(): void;
  onOpen(chat: Chat): void;
  onDelete(chat: Chat): void;
}

function optionText(chat: Chat): string {
  const status = chatStatusLine(chat);
  return status === "" ? chatTitle(chat) : `${chatTitle(chat)} · ${status}`;
}

/** On a phone there is no sidebar: a plain select to switch chats, New chat, and Delete this chat. */
export function ChatPicker({ chats, activeId, onNew, onOpen, onDelete }: ChatPickerProps) {
  const active = chats.find((chat) => chat.id === activeId);

  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <label htmlFor={CHAT_PICKER_ID} className="mb-1 block px-1 text-sm font-medium text-ink">
          Chat
        </label>
        {/* 16px text, or phones zoom in when the select is tapped. */}
        <select
          id={CHAT_PICKER_ID}
          value={activeId}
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
      </div>
      <button
        type="button"
        onClick={onNew}
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand-soft px-3 text-sm font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus aria-hidden="true" className="size-4" />
        New chat
      </button>
      <button
        type="button"
        aria-label="Delete this chat"
        onClick={() => active && onDelete(active)}
        className="grid size-11 shrink-0 place-items-center rounded-xl border bg-card text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
