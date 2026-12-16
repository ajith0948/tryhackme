# What we are building

BriefReady helps freelancers and small teams who get requests like "Build a modern website
quickly". It shows what the client really said, what is unclear and what is missing, so nobody
starts work on a guess. That prevents rework, arguments and unpaid hours.

## The main journey (this is what judges score)

1. Paste a client's message, or click one of three samples.
2. Click **Review**.
3. See the original message with highlights, next to every point labelled Confirmed, Unclear or Missing.
4. Edit the brief, the checklist and the questions.
5. Copy them and send the questions to the client.

A judge must finish this without help, on a laptop or a phone.

## Round 2 marks

| What judges score | Points | Who carries it |
|---|---|---|
| The core workflow runs end to end | 30 | Both, at the join |
| Technical depth and reliability | 25 | Person 1 |
| Progress against the Round 1 plan | 20 | Both |
| The three improvements we name for Round 3 | 15 | `docs/SUBMISSION.md` |
| Usability so far | 10 | Person 2 |

## The three labels

| Label | Meaning | Example |
|---|---|---|
| Confirmed | The client wrote it, and two people would read it the same way | "with online ordering" |
| Unclear | The client mentioned it, but it can be read more than one way | "about 5 pages", "modern", "before Diwali" |
| Missing | The project needs it and the client never mentioned it | Who writes the page text |

## The list that must work by Saturday 6 PM

- [ ] Paste a request, or click a sample
- [ ] See the original message with the review, with highlights
- [ ] See points labelled Confirmed, Unclear or Missing, with quotes
- [ ] See "modern", "simple", "ASAP" and "quickly" flagged, each with a reason
- [ ] See the verification receipt, with any rejected AI point crossed out
- [ ] A pasted chat thread is spotted, and the user is told to paste only the client's messages
- [ ] Edit the brief and the checklist; open fields read "To be confirmed"; own text is tagged
- [ ] See, edit, reorder and remove up to 7 questions
- [ ] Copy the brief, the checklist and the questions
- [ ] If the AI is down, the quick check still gives a result

**Added on 15 December:** login and saved chats, with a database for them. Since 16 December only logged-in people can use the app, and a visitor sees a landing page. See [ACCOUNTS.md](ACCOUNTS.md).

**Not now:** file uploads, dark mode, and the three Round 3 improvements (proof chain, only the client confirms,
questions in the client's language).

## Two worked examples

Complete and exact, in `src/contract/expected.ts`:

- "Build a modern website quickly" gives Confirmed 1, Unclear 2, Missing 6, and 7 questions.
- The bakery message gives Confirmed 4, Unclear 4, Missing 6. The AI also claimed "Home delivery",
  the client never said it, so our code rejected it and the receipt shows it crossed out.
