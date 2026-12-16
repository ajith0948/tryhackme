# Plan: several chats, and the client's reply

Two features, asked for by the team on 13 December:

1. **Several chats at once,** like a chat app. A list of chats on the left. Switch between them in one click. Each
   chat keeps its own message, review, edits and tab.
2. **The client's reply.** After the questions are sent, the client answers. The user pastes the answer into the
   same chat, and BriefReady checks it together with the first message. Then it says plainly: **good to go**, or
   which questions are still open. No more copying the old message and the reply together by hand.

Keep both simple. **No localStorage or sessionStorage.** Chats live in the page's memory (React state). For a guest
that is the only place, so closing or refreshing the tab clears them, and the screen says so.

**Since 15 December** someone who logs in keeps their chats: a copy is saved, encrypted, in their account. Nothing
in this document changes for a guest. How saving works, and what the screen says about it, is in
[ACCOUNTS.md](ACCOUNTS.md).

## How it works

- `src/lib/chats.ts` holds everything about chats as plain functions (tested in `tests/unit/screen/chats.test.ts`):
  the `Chat` type, `chatsReducer`, `requestText`, `conversationText`, `turnStarts`, `chatTitle`, `chatStatusLine`,
  `verdict`, `fromLatestReply`, `answeredLater`, `replySummary`, `topicName`, `replyFits`.
- `src/lib/use-chats.ts` is the React hook: `useChats()` returns `{ chats, active, state, dispatch, send }`.
  `send(chat, kind)` posts to `/api/review` and stores the answer in that chat, even if the user has opened
  another chat meanwhile. An answer that is no longer awaited (Start again, or a newer request) is ignored. An
  empty reply is never sent (the hook and the reducer both refuse it).
- **A reply is just more of the client's text.** The engine is unchanged in shape: the screen sends
  `turns.join("\n\n")` (first message, blank line, reply). `result.original` is exactly that text, so every quote
  still points at the client's own words. `turnStarts(turns)` says where each message starts, so the screen can
  label the reply.
- **The verdict** comes from the questions the user still has (`draft.questions`): none left = You're good to go,
  1 or 2 = Nearly there, more = Not ready yet, quick check = Quick check only. Questions the user removes count as
  answered. Its words live in `src/lib/verdict-words.ts` (tested in `tests/unit/screen/verdict-words.test.ts`).
- **What the reply settled** comes from `replySummary(chat)` (one row per topic, in plain words) and
  `answeredLater(chat)` (Unclear points a later message answered).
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
   "sweetcrumbs.in", and the engine still asked "Do you already have a domain name?". A name counts only when the
   words around it say it is theirs: "hosting on hostinger.in" and "hostinger.in hosting" still get the question.
   "Yes, we have both" settles it. The exact rule is in RULES.md, section 9.

## The screen

### Sidebar (laptop)

| Part | What it shows |
|---|---|
| **New chat** button (top) | Opens an empty chat, or the empty one if there is one already. The cursor goes into its box |
| **Chats** list (label "Chats", which also names the list for screen readers) | Newest first. Each row: the title (`chatTitle`, one line, cut with …; the full title shows on hover) and the status line (`chatStatusLine`). The open chat is highlighted. A small dot ("New result" on hover, ", new result" for screen readers) means a result came in that the user has not seen. When the list is longer than the space, it scrolls, with a fade at the bottom while more is hidden below, and a fade at the top once it is scrolled |
| Delete button on each row | Icon only, named "Delete chat: {title}". It sits over the end of the row, so the title gets the whole width. Shows on hover or focus on a laptop, always on touch screens. Deletes at once and shows the toast **Chat deleted**, with the chat's title under it and an **Undo** button (44 pixels tall). Focus moves to the chat now in its place, or to New chat |
| **Menu** label, then the menu (unchanged) | Review a message, How it works, About BriefReady |
| Note at the bottom | Guest: **Chats stay in this tab. Refreshing clears them.** and, if login is switched on, **Log in to keep them**. Logged in: whether the chats are saved (the words are in ACCOUNTS.md) |
| Account button, under the note | **Log in**, or the person's initial and name. Opens the login card on the About page. Not there while login is switched off |

The sidebar is 256 pixels wide, 288 from 1024 pixels up.

The status line (`chatStatusLine`) is one of: **Empty**, **Not reviewed yet**, **Reviewing…**, **Checking the
reply…**, **Review failed**, **Quick check only**, **Good to go**, **{n} question(s) to ask**.

### Phone (no sidebar)

Under the menu row, on the workspace page only:

- A select named **Chat** on a row of its own, listing every chat ("{title} · {status}", with "• " in front when
  a result came in that the user has not seen). 16px text, so phones do not zoom in.
- Under it, the open chat's status line, which is also the select's description for screen readers.
- Then a wide **New chat** button and a **Delete** button (named **Delete this chat**). Both 44 pixels tall.
- When logged in, the line that says whether the chats are saved.

The account button is at the top right, beside the name of the site, on every page.

Nothing wider than 360 pixels.

### Undo

Undo puts the chat back where it was. It opens it again only if it was the open chat. Focus goes to the chat that
came back: its row on a laptop, the Chat select on a phone (never back to the Delete button), and screen readers
hear **Restored {title}**.

### The message card, after a review

- The first message, then each reply under a small label **Client's reply** (several: **Client's reply 1**,
  **Client's reply 2**). Once there is a reply, the first message has a label too: **Client's first message**.
  The highlights still work across all of them.
- Laptop: the message box opens at the newest reply, with about 48 pixels of the earlier text still in view above
  it, so it is clear there is more. If the start of the newest reply is already in view, the box stays at the top. This
  happens once, the first time the page is shown: a result that arrives while How it works or About is open is
  measured when the user comes back.
  The message box never gets shorter than 160 pixels (the card scrolls instead), and the reply box stops growing at
  192 pixels and scrolls inside, so a long reply cannot squeeze the client's message.
- Phone: the closed view shows the first lines of the message, with **Show all** (then **Show less**). Once there is
  a reply, it shows the newest reply (with its label) instead, and the button reads **Show the whole
  conversation** (then **Show less**).
- Under it, the reply box. Until it is needed it is one button, **Client replied? Add their reply**, so the verdict
  stays near the top on a phone. It opens from that button or from the verdict's **Add the client's reply**, and
  the cursor goes into the box. It stays open while it holds a reply, while a reply is checked, or after a reply
  failed.
  - Label: **Client replied?** Hint: **Paste their answers. We check them together with the first message.**
    Then: **Tip: answers in full sentences work best.**
  - Box hint: **Paste the client's reply here**
  - Button: **Update review** (Ctrl+Enter works too). While checking: **Checking the reply…**
  - The character count ("{used}/{room}") shows only near the limit (once 80% of the room is used).
  - **Update review** stays off until the reply is ready: not empty, an answer, not a pasted chat, and not too long.
  - Warnings, from `quickScan(reply)`, `looksLikeAnswer(reply)` and `replyFits(chat)`:
    - vague words: **Vague words:** and each word once, as a small chip
    - looks like a chat: the same sentence as the paste box, **This looks like a chat. For now, paste only the
      client's messages, so your own words are never mistaken for theirs.**
    - an empty reply, or only words like ok, okay, yes, no, thanks, thank you, sure, fine ("ok thanks", "yes that
      is all"): **This doesn't look like an answer yet.** A short reply is an answer ("UPI only", "5 pages",
      "No delivery", "1 Nov"), and so is anything with a number in it ("30000 rupees")
    - too long: **Together with the earlier messages this is too long. Trim the reply to the answers.**
    - the reply's check failed: the server's message, word for word (`updateError`, when `updateKind` is "reply")
  - If the user edited the brief or questions: **Update review? Your edits will be lost.** (`DiscardConfirm`).
    The box cannot be changed while this question is open (or while the reply is checked), and confirming sends
    only a reply that passes the same checks as the button.
- **Start again** puts the whole conversation back in the paste box.

### The results card

- While a reply is checked, the old result stays, dimmed, with the status line **Checking the reply…** (after the
  quick check's Try again, where there is no reply: **Reviewing the message again…**). Which one comes from
  `chat.updateKind`.
- A failed Try again says why right under the **Try again** button (not in the reply box), and focus goes back to
  Try again. **Try again? Your edits will be lost.** closes as soon as it is answered.
- **The verdict** is one calm card at the top, above the summary. A title and one plain line:

| Verdict | Title | Line |
|---|---|---|
| ready, after a reply that confirmed something and left nothing to ask | **You're good to go** | The reply answered everything. Check the brief, then start the work. |
| ready, otherwise | **You're good to go** | Nothing left to ask. Check the brief, then start the work. |
| almost | **Nearly there** | Ask {n} more question(s), then you're good to go. |
| open, first review | **Not ready yet** | Ask these {n} questions first. When the client answers, paste their reply under their message. |
| open, after a reply | **Not ready yet** | Ask these {n} questions, then you're good to go. |
| quick | **Quick check only** | The AI was unavailable, so nothing could be confirmed yet. Try again for a full review. |

  "ready" needs "More questions" to be empty too.
  - After a reply, **Answered in the reply**: one row per topic, a green check, the topic in bold and what the
    client said after it ("**Payment**: Online payment by UPI", "**Pages**: Home, Menu, Order, About, Contact").
    The topic is never said twice ("Deadline: 1 November 2026" and "Deadline 1 November 2026" under Deadline read
    "1 November 2026"; "Budget of 30,000 rupees" reads "30,000 rupees"; an item that only repeats the topic is
    left out). A count with the page names shows the names ("Three pages: Home, Menu" reads "Home, Menu"). "Delivery and
    pickup" under Delivery or pickup is an answer, so it stays. What the client wants comes first, then what they do not want, in plain words, never as "Not
    wanted:" ("**Delivery or pickup**: Pickup from the shop, no delivery"). Later items start in lower case when the
    client wrote them so ("Write the text, send the photos and make the logo"); names and acronyms keep their
    capitals. Domain and hosting share one row: **Domain** while hosting is still to ask, **Hosting** while the domain
    is, and **Domain or hosting** while both are (the reply only named "hostinger.in", which may be either). At
    most 4 rows, then **Show {n} more** (and **Show less**). If the reply confirmed nothing and questions are still
    to ask: **The reply didn't confirm anything new.** (Not when the verdict is "good to go".)
  - With questions left (almost, open): **Still to ask**, the first 3 questions, numbered 1, 2, 3 from the top
    whatever was removed, then **and {n} more**.
  - Buttons, with questions left: **Copy question** / **Copy questions** (main), **Add the client's reply**, and a
    small link **See all questions** (opens the Questions tab; focus goes to its heading). Copy shows **Copied** for
    a moment and the toast says **Copied** once to screen readers (the button keeps its name). After a reply the
    text starts with **Thanks for your answers! A few more questions before I start:**. With exactly one question
    it reads **One more question before I start:** (first review: **Hi! One quick question before I start:**) and
    the question has no number. If the user emptied the list, it copies the More questions instead. The main button
    keeps a fixed minimum width, so **Copied** does not move the buttons beside it.
  - Buttons, ready: **See the brief** (main; focus goes to the **Project brief** heading) and **Copy brief**.
  - No raw counts and no chips: the numbers are in the summary under it.
- The summary under the verdict: after a reply, under **Unclear**, **{n} answered in the reply** (when n > 0).
- Review tab: an Unclear point that a later message answered (`answeredLater`) gets a small green tag with an icon,
  **Answered in the reply**, comes after the open ones, and looks quieter.
- The copy bar above the tabs (Copy questions, Copy brief, Copy checklist) is quiet: the verdict holds the main
  button.
- The hidden heading that gets focus says the verdict too: "Review finished. Nearly there. 9 confirmed, 5 unclear
  (2 answered in the reply), 2 missing." The summary's screen-reader label adds the same "(2 answered in the
  reply)".

### Focus and announcements

- Opening a chat from the list keeps focus on the list, and a polite live region says **Opened {title}**.
- Deleting and Undo: see "Undo" above.
- A new result moves focus to its hidden heading once (`round > seenRound`), then marks it seen. On a phone the
  verdict is then scrolled to the top of the screen (on a laptop only if it is out of sight). Instantly with
  reduced motion.
- A result that arrives while How it works or About is open stays unseen (`ReviewApp visible={false}`): it is
  announced, and marked seen, when the user comes back.
- New chat and Start again put the cursor in the paste box.

## Tests

- Unit (all done):
  - `tests/unit/screen/chats.test.ts`: the reducer and the helpers in `chats.ts`.
  - `tests/unit/screen/verdict-words.test.ts`: the verdict's words, `answeredText`, `looksLikeAnswer`.
  - `tests/unit/screen/message-panel.test.ts`: `splitByTurn`, including a highlight that crosses into the next
    message and one at the very start of a reply.
  - The engine fixes, in `tests/unit/engine/`.
- Browser (`tests/e2e/chats.spec.ts`, done), with fake `/api/review` answers, on the laptop and phone projects:
  1. Two chats: review one, open a new one, type, switch back: each keeps its own message, result and tab.
  2. Reply: the reply box waits behind its button. Review the bakery, paste a reply, check the request sent the
     message and the reply a blank line apart, see **Checking the reply…**, **Client's first message**,
     **Client's reply** and **Nearly there**.
  3. After a reply, the verdict lists **Answered in the reply** by topic (4 rows, then **Show 1 more**) and **Still
     to ask**, and **Copy questions** copies the thank-you follow-up (then **Copy question** for one, and the More
     questions once the list is emptied). **See all questions** puts focus on the Questions heading.
  4. An Unclear point the reply answered shows **Answered in the reply**, comes after the open ones, and the
     summary says **2 answered in the reply**.
  5. A reply answer with no questions shows **You're good to go**, and **See the brief** puts focus on **Project
     brief**.
  6. While **Update review? Your edits will be lost.** is open the reply cannot change, and a reply emptied anyway
     is not sent.
  7. Delete the open chat, then Undo: it opens again, and focus is on its row (laptop) or the Chat select (phone),
     not on Delete.
  8. Undo by keyboard (Alt+T, Tab, Enter): focus lands on the chat that came back, and a chat that was not open
     does not take over.
  9. On a phone: the Chat select's layout, it switches chats, and nothing is wider than the screen.
- Browser (`tests/e2e/journey.spec.ts`): the first review's verdict (**Still to ask**, **and 4 more**), the closed
  reply box, the tip and **This doesn't look like an answer yet.**
