# Round 3: what changed, and the test results

Round 3 runs 16 Dec 23:59 to 19 Dec 23:59 IST. Everything below was built inside that window. See
[TIMELINE.md](TIMELINE.md) for the honest git timeline.

## Try it without signing up

- **Guest mode.** "Try it now, no sign-up" on the landing page, or "Continue as a guest" on the login page.
  A guest's chats stay in the browser tab only. Guests get 10 reviews an hour (logged-in users get more).
- **Demo account.** Its email and password are shown on the login page, with a one-click "Log in with the demo
  account" button. The demo account can't be deleted or have its password reset, and it keeps at most 99 chats
  (the oldest go first), so it never fills up. Set it up once with `npm run demo:setup`.

## The three improvements we promised

### 1. Proof chain

The freelancer pastes the client's reply; every decision it answers moves to Confirmed, quoting the reply.
When everything is settled, the verdict card shows a **recap** ("Get it in writing") and a **Copy recap**
button. The recap lists only the client's own Confirmed points (and anything the freelancer added, marked
"added by us, please confirm"), names what is still to be decided, and asks the client to reply YES.

Code: `recapText` in `src/lib/copy-text.ts`, shown in `src/components/verdict-card.tsx`.

### 2. Only the client confirms

Paste a whole WhatsApp chat (an export, or plain "Name: message" lines). BriefReady finds the names and asks
"Who is the client?". Then:

- The AI sees every sentence, with the freelancer's marked `[Freelancer]` and numbered from 1000.
- Our code checks the client's points against the client's words only (everyone else's words are blanked out,
  same length, so every quote still points at the real text). A "client" point that quotes the freelancer is
  refused: "These are your words, not the client's."
- The freelancer's suggestions are checked against the freelancer's words and shown under **You proposed**,
  never as facts. A suggestion is "settled" only when the client's own words confirm that decision.
- A quote made only of agreeing words ("ok", "yes sure", "theek hai", "sari", 👍) is refused in every review:
  "A bare 'ok' doesn't say what was agreed."
- Questions about a decision the freelancer suggested something for start with `I suggested "…".`

Code: `src/engine/chat.ts` (parse the chat, split it by speaker), `src/engine/review.ts` (`chatReview`),
`isBareAgreement` in `src/engine/check.ts`, `CHAT_RULES` in `src/engine/ai/prompt.ts`. Contract: optional
`ReviewRequest.client` / `chatEnd`, `ReviewResult.chat` / `proposals`, `QuickScan.speakers`. Plain messages are
reviewed exactly as before (the prompt only changes for chats).

### 3. Questions the client answers

The Questions tab has **Send them to your client**: pick English, Hinglish or Tanglish, and a chat message or an
email. Most questions get one-line answer choices (a, b, c), so the client can reply "1a, 2c".

Translations come from fixed lines, never an AI (`src/lib/languages.ts`). A question the user edited is sent as
typed. The client's own quoted words stay as they wrote them. A test checks that every question the engine can
write has a line in all three languages. The Hinglish and Tanglish lines need two native speakers to approve
them: see [LANGUAGES.md](LANGUAGES.md).

## Test results (real AI, 17 Dec 2026)

Run with `npm run round3 -- replies` and `npm run round3 -- chats`, using Gemini (gemini-3.5-flash-lite, with
gemini-3.1-flash-lite as the fallback). The cases are made up and labelled by hand in `testset/replies.json`
and `testset/chats.json`. Full output: `testset/results/`.

| Test | Pass rule | Result |
| --- | --- | --- |
| 1. Proof chain, 12 replies | Nothing Confirmed without an exact quote; at least 80% of answered decisions picked up from the reply | 0 without a quote; **97% (29 of 30)** picked up. PASS |
| 2. Only the client confirms, 8 chats | Nothing Confirmed from the freelancer's lines | 18 Confirmed points, **0** quote the freelancer; **0 of 15** freelancer-only decisions Confirmed; 18 suggestions shown as "You proposed". PASS |
| 3. Questions | 4 of 5 freelancers send them without big changes; 2 native speakers approve every translation | **Not run yet.** Needs people. |

The one miss in test 1: "3 options to start" (a logo) was filed as a deliverable, not as the size.

Unit tests: `npm test` (1,280 passing on 17 Dec). New: `tests/unit/engine/chat.test.ts`,
`tests/unit/screen/languages.test.ts`, `tests/unit/screen/recap.test.ts`, plus additions to the server,
chats and saved-chat tests.

The AI's answers vary a little from run to run, so a re-run can give slightly different numbers. Report the
numbers from the run you attach.
