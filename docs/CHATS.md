# Plan: several chats, and the client's reply

Two features, asked for by the team on 13 December:

1. **Several chats at once,** like a chat app. A list of chats on the left. Switch between them in one click. Each
   chat keeps its own message, review, edits and tab.
2. **The client's reply.** After the questions are sent, the client answers. The user pastes the answer into the
   same chat, and BriefReady checks it together with the first message. Then it says plainly: **good to go**, or
   which questions are still open. No more copying the old message and the reply together by hand.

Keep both simple. **No database, no login, no localStorage or sessionStorage.** Chats live in the page's memory
(React state) only, so closing or refreshing the tab clears them. That also keeps product rule 6: the client's text
is never stored. The screen says so.

## How it works

- `src/lib/chats.ts` holds everything about chats as plain functions (tested in `tests/unit/screen/chats.test.ts`):
  the `Chat` type, `chatsReducer`, `requestText`, `turnStarts`, `chatTitle`, `chatStatusLine`, `verdict`,
  `fromLatestReply`, `replyFits`.
- `src/lib/use-chats.ts` is the React hook: `useChats()` returns `{ chats, active, dispatch, send }`.
  `send(chat, kind)` posts to `/api/review` and stores the answer in that chat, even if the user has opened
  another chat meanwhile. An answer that is no longer awaited (Start again, or a newer request) is ignored.
- **A reply is just more of the client's text.** The engine is unchanged in shape: the screen sends
  `turns.join("\n\n")` (first message, blank line, reply). `result.original` is exactly that text, so every quote
  still points at the client's own words. `turnStarts(turns)` says where each message starts, so the screen can
  label the reply.
- **The verdict** comes from the questions the user still has (`draft.questions`): none left = Good to go,
  1 or 2 = Nearly there, more = Not ready yet, quick check = Quick check only. Questions the user removes count as
  answered.
- **Only the open chat is on screen.** `AppShell` renders `<ReviewApp key={active.id} ... />`, so switching is
  instant and nothing leaks between chats. All state that must survive a switch lives in the `Chat`.

## Engine fixes needed for "good to go"

Tried on the real engine with the bakery sample and a full reply: questions fell from 9 to 3, but three engine
habits kept "good to go" out of reach. Fix them in `src/engine`, with tests, and keep RULES.md in step:

1. **A later exact budget answers an earlier vague one.** "budget is flexible" followed later by "30,000 rupees" is
   settled: no question, no "to be confirmed" line. A vague remark *after* the amount ("30,000, but flexible") is
   still asked. Budget only: two deliverables are different things.
2. **The AI prompt names each follow-up decision.** It now lists ordering-upkeep and the others by id only, so the
   AI filed "My son will keep the items and prices up to date" under purpose. Give each one line, using the titles
   in `decisions.ts`.
3. **A domain name counts as having a domain.** "We already have the domain sweetcrumbs.in" was quoted as
   "sweetcrumbs.in", and the engine still asked "Do you already have a domain name?".

## The screen

### Sidebar (laptop)

| Part | What it shows |
|---|---|
| **New chat** button (top) | Opens an empty chat, or the empty one if there is one already. The cursor goes into its box |
| **Chats** list | Newest first. Each row: the title (`chatTitle`, one line, cut with …) and the status line (`chatStatusLine`). The open chat is highlighted. A small dot means a result came in that the user has not seen |
| Delete button on each row | Icon only, named "Delete chat: {title}". Shows on hover or focus on a laptop, always on touch screens. Deletes at once and shows the toast **"Chat deleted"** with **Undo** |
| Menu (unchanged) | Review a message, How it works, About BriefReady |
| Note at the bottom | **Chats stay in this tab.** Nothing is saved, so refreshing the page clears them. |

### Phone (no sidebar)

Under the menu row, on the workspace page only: a select named **Chat** listing every chat ("{title} · {status}"),
a **New chat** button and a **Delete this chat** icon button. Nothing wider than 360 pixels.

### The message card, after a review

- The first message, then each reply under a small label **Client's reply** (several: **Client's reply 1**,
  **Client's reply 2**). The highlights still work across all of them.
- Under it, the reply box:
  - Label: **Client replied?** Hint: **Paste their answers. We check them together with the first message.**
  - Box hint: **Paste the client's reply here**
  - Button: **Update review** (Ctrl+Enter works too). While checking: **Checking the reply…**
  - Warnings, from `quickScan(reply)` and `replyFits(chat)`:
    - looks like a chat: the same sentence as the paste box
    - not a project or answer: **This doesn't look like an answer yet.**
    - too long: **Together with the earlier messages this is too long. Trim the reply to the answers.**
    - the check failed: the server's message, word for word (`updateError`)
  - If the user edited the brief or questions: **Update review? Your edits will be lost.** (`DiscardConfirm`)
- **Start again** puts the whole conversation back in the paste box.

### The results card

- While a reply is checked, the old result stays, dimmed, with the status line **Checking the reply…** (after the
  quick check's Try again, where there is no reply: **Reviewing the message again…**)
- **The verdict** sits at the top, above the summary:

| Verdict | Title | Text |
|---|---|---|
| ready | **Good to go** | No questions left to ask. Check the brief, then start the work. (Only when "More questions" is empty too.) |
| almost | **Nearly there** | Ask {n} more question(s) before you start. |
| open | **Not ready yet** | Ask these {n} questions before you start. (First review only, add:) When the client answers, paste the reply under their message. |
| quick | **Quick check only** | The AI was unavailable, so nothing could be confirmed yet. Try again for a full review. |

  After a reply, also: **From the reply: {c} confirmed, {u} unclear.** with the confirmed titles as small green chips
  (at most 6, then "+{n} more").
  Buttons: **See the questions** (almost and open), **Add the client's reply** (moves the cursor to the reply box),
  **See the brief** (ready).
- The hidden heading that gets focus says the verdict too: "Review finished. Good to go. 16 confirmed, …".
- **Copy questions** after a reply starts with **Thanks for your answers! A few more questions before I start:**
  (`questionsText(draft, true)`).

### Focus and announcements

- Opening a chat from the list keeps focus on the list, and a polite live region says **Opened {title}**.
- A new result moves focus to its hidden heading once (`round > seenRound`), then marks it seen.
- New chat and Start again put the cursor in the paste box.

## Tests to add

- Unit: `tests/unit/screen/chats.test.ts` (done), engine fixes in `tests/unit/engine/` (done).
- Browser (`tests/e2e/chats.spec.ts`, done), with fake `/api/review` answers:
  1. Two chats: review one, open a new one, type, switch back: each keeps its own message and result.
  2. Reply: review the bakery, paste a reply, check the request sent the message and the reply a blank line apart,
     see **Client's reply**, the verdict and **From the reply**.
  3. A reply answer with no questions shows **Good to go**.
  4. Delete a chat, then Undo.
  5. On a phone: the Chat select switches chats, and nothing is wider than the screen.
