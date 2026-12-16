# Screen design

One page. No menu, no login, no settings. Someone who has never seen it should know what to do in five
seconds. Plain, calm and formal, in the navy and gold of our Round 1 slides. Light theme only.

## Before the review

```
┌──────────────────────────────────────────────────────────────┐
│ BriefReady                                                   │
│                                                              │
│  Know what your client really asked for.                     │
│  Paste their message. See what is confirmed, what is         │
│  unclear, and what to ask before you start.                  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ Paste your client's message here                       │  │
│  │                                                        │  │
│  └────────────────────────────────────────────────────────┘  │
│  Vague words: modern · quickly                      29/5,000 │
│  [ Review ]                                                  │
│                                                              │
│  No message handy? Try a sample:                             │
│  [Five vague words] [Bakery chat message] [Tuition centre…]  │
│                                                              │
│  Privacy note                                                │
│  1 Paste the message → 2 Check the points → 3 Send questions │
└──────────────────────────────────────────────────────────────┘
```

## After the review, on a laptop

```
┌────────────────────────┬─────────────────────────────────────┐
│ CLIENT'S MESSAGE       │ ✓ Confirmed 4  ? Unclear 4  ○ Missing 6 │
│ (stays in view while   │ Checked by code: AI proposed 9 ·    │
│  the right side        │ 8 verified · 1 rejected        [▾]  │
│  scrolls)              │─────────────────────────────────────│
│ Need a ▓website for my │ [Review] [Brief & checklist] [Questions] │
│ bakery▓ Sweet Crumbs.  │                                     │
│ ░About 5 pages░, with  │  ✓ Confirmed                        │
│ ▓online ordering▓...   │    Online ordering  "online ordering"│
│                        │  ? Unclear                          │
│ [Start again]          │    Number of pages "About 5 pages"  │
└────────────────────────┴─────────────────────────────────────┘
```

On a phone, everything is one column: summary, then the message (first 3 lines, with "Show all"), then the
tabs. Nothing scrolls sideways at 360 pixels wide. (Use a grid: in the code, put summary, message and tabs in that
order. On a laptop, the message takes the left column and spans both rows.)

## Colours

| Use | Colour |
|---|---|
| Headings, main button | navy `#13285A` |
| Thin accent lines only (too pale for text) | gold `#C49A2C` |
| Page background, panels | white, `#F4F6FA` |
| Text, quiet text | `#1B2232`, `#5A6375` |
| Confirmed | `#1F6B39` on `#E5F3E9` |
| Unclear | `#8A5000` on `#FCEFD3` |
| Missing | `#4A505C` on `#EEF0F3` |

Never use colour alone: every label also has its icon and word (✓ Confirmed, ? Unclear, ○ Missing). Confirmed
highlights have a solid underline, and Unclear ones a dotted underline.

## Words on the screen

| Where | Text |
|---|---|
| Heading | Know what your client really asked for. |
| Under it | Paste their message. See what is confirmed, what is unclear, and what to ask before you start. |
| Box hint | Paste your client's message here |
| Vague words found | Vague words: {words} |
| Looks like a chat | This looks like a chat. For now, paste only the client's messages, so your own words are never mistaken for theirs. |
| Not a project | This doesn't look like a project request. Try a sample? |
| Over 5,000 characters | Trim this to the request itself. |
| Privacy note (guest) | Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. We store your text only if you log in. Your text goes to Google's Gemini AI (free plan), which may use it to improve its products. |
| Privacy note (logged in) | Don't paste passwords or payment details. We hide email addresses, Indian mobile numbers and phone numbers that start with +. Your chats are saved to your account, encrypted. Your text goes to Google's Gemini AI (free plan), which may use it to improve its products. |
| While working | Reading the message… then Checking every quote… |
| Failed | Something went wrong. Your text is still here. [Try again] |
| Receipt | Checked by code: AI proposed {n} · {n} verified · {n} rejected |
| Nothing rejected | Every point the AI proposed is in the client's own words. |
| Empty checklist | Nothing is confirmed yet, so there is nothing to list. |
| Under the questions | Ask these before you start. You can edit, reorder or remove any of them. |
| Extra questions | More questions ({n}) |
| Start again, after edits | Start again? Your edits will be lost. [Start again] [Keep editing] |
| Copied | Copied |
| Copy is blocked | Copying is blocked here. Select the text below and copy it. (Show it in a text box.) |

Show error messages that come from the server word for word.

## How each part behaves

**Paste box.** Review is off while the box is empty, too long, looks like a chat, or is not a project. A sample
fills the box, and does not start the review. `Ctrl+Enter` also starts it. The warnings come from
`quickScan(text)`, which runs on every change.

**Working.** The message appears at once with its vague words highlighted, and a placeholder where the results
will be. Give up after 45 seconds and show the "Failed" message. The text is never lost.

**Banner.** If `result.notice` is not null, show it above the results in a pale yellow strip. When `result.mode` is
`quick`, the strip also has a "Try again" button that sends the same text again.

**Highlights.** Every Confirmed and Unclear quote is highlighted in the original message. Clicking one opens
the Review tab and moves to its point. Clicking a point's quote moves to its highlight. Both flash briefly.

**Review tab.** Three groups: Confirmed, Unclear, Missing. Each point shows its title, its quote, its reason and a
small grey tag with its category: Deliverable, Feature, Constraint, Date, Responsibility or Look. A point with
`exclusion` shows "Not wanted:" before its title, unless the title already starts with No, Not, Don't or Without.
Hide an empty group.

**Receipt.** One line, hidden when `result.receipt` is null or `proposed` is 0. Show the "Nothing rejected" sentence
only when nothing was rejected **and** nothing was downgraded. Click to open: each rejected claim crossed out
with its reason, then each downgraded one as "Moved to Unclear" with its reason. Cross-outs also need hidden
text saying "rejected" for screen readers.

**Brief.** Click any line to edit it. Enter or clicking away saves; Escape cancels. A line the user changes or adds
shows the tag "added by you". Client lines show their quote. Each field has "+ Add line", and each line a
remove button. The checklist sits under the brief and works the same way.

**Questions.** A numbered list. Each can be edited, moved up, moved down and removed. Saving an empty one removes it. "More questions" is closed
at first, and each one inside has an "Add" button.

**Start again.** Goes back to the paste box, with the message still in it.

**Copy.** Three buttons, visible on every tab: **Copy questions** (the main one), Copy brief, Copy checklist.

## What gets copied

Plain text, exactly in these shapes. Add `("quote")` only to lines whose source is `client`. Leave out a field with no
lines, but keep a "None stated" line.

```
PROJECT BRIEF

Deliverables
- Website for a bakery ("website for my bakery")

Size
- To be confirmed. The client said "About 5 pages".

Purpose and features
- Gallery page (added by us, please confirm)
```

```
DELIVERABLES CHECKLIST

[ ] Website for a bakery (pages to be confirmed)
[ ] Gallery page (added by us, please confirm)
```

```
Hi! A few quick questions before I start:

1. Which pages do you need? A list of page names is enough.
2. Who will provide the text, photos and logo?

Thank you!
```

The screen says "added by you", and the copy says "added by us, please confirm", because the client reads the
copy.

## Everyone can use it

- Everything works with the keyboard alone, and the focused item is always visible. Arrow keys change the tab at
  once (`activateOnFocus` on the tab list).
- Icon buttons have names for screen readers, such as "Move question 2 up".
- New results, errors and "Copied" are announced (`aria-live="polite"`).
- Buttons are at least 44 pixels tall on a phone, and text is never below 14 pixels.
- Turn animations off for people who ask for less motion (`motion-reduce:`).
