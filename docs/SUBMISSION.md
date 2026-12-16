# Round 2 submission

Deadline: **Sunday 13 December, 10:00 AM IST.** Aim for Saturday 9 PM. Late entries are not looked at.

## The seven things to hand in

| # | Item | Status |
|---|---|---|
| 1 | Working project link | TO FILL IN |
| 2 | Source-code link (public) | TO FILL IN |
| 3 | Updated project PDF | TO FILL IN |
| 4 | Completed features | Below |
| 5 | Technology and implementation | Below |
| 6 | Changes from the original plan | Below |
| 7 | Three Round 3 improvements | Below |

The event page also asks each person for **their role and the part they built, in their own words**.

## 4. Completed features

Tick only what works on the live link. Delete anything that does not.

- [ ] Paste box with three sample requests and instant vague-word warnings
- [ ] The original message beside the review, with linked highlights
- [ ] Every point labelled Confirmed, Unclear or Missing, with the client's exact words and a reason
- [ ] Missing decisions found from a fixed checklist, with follow-ups for features like online ordering
- [ ] Verification receipt showing what the AI claimed and our code rejected
- [ ] Editable brief and deliverables checklist; anything unconfirmed reads "To be confirmed"
- [ ] Up to 7 questions in priority order, editable and reorderable
- [ ] One-click copy for the brief, the checklist and the questions
- [ ] Quick check that still works when the AI is unavailable
- [ ] Emails, Indian mobile numbers and + numbers hidden before the AI sees the message

## 5. Technology and implementation

Next.js, TypeScript, Tailwind CSS and shadcn/ui, hosted on Vercel. Each review makes one call to
Google Gemini (free tier: `gemini-3.5-flash-lite`, with `gemini-3.1-flash-lite` as backup), which proposes points and cites the sentence each one came from. Our own
code then checks every quote word for word, looks for "no", "maybe" and "or" around it, and requires a
real date, number or amount before a deadline, size or budget is Confirmed. Templates we wrote build the brief, checklist and
questions, so nothing the client reads is invented. Tested with Vitest and Playwright.

**AI help:** Claude Code wrote most of the code and documents, from our plan and under our direction. We
reviewed and tested the result. (Change this if it is not accurate.)

**Templates and libraries:** create-next-app, shadcn/ui, Base UI, Tailwind CSS, Zod, the Google Gen AI SDK.
The vague-word list started from ISO/IEC/IEEE 29148 and NASA's ARM tool, and our checklists from public
client questionnaires.

## 6. Changes from the original plan

| Round 1 plan | Now | Why |
|---|---|---|
| Two-week build | 72-hour build | The official window |
| First versions of the three improvements in Round 2 | All three in Round 3 | With 72 hours, we made the core reliable first |
| Paste a whole WhatsApp chat | The site spots a chat and asks for only the client's messages | Reading a chat safely is Round 3 improvement 2 |
| Questions in English, Hinglish or Tanglish | English questions. Hindi and Tamil words for "no" and "maybe" are already understood | Round 3 improvement 3 |
| Change any label | Edit, add or remove any line of the brief, checklist or questions | Simpler, with the same control |
| Local Qwen tested as well as Gemini | Gemini is live. Qwen works on our laptops but is not measured yet | Time |
| Five user tests | TO FILL IN, after testing | |
| 40 labelled test requests | 20 now, 40 in Round 3 | Time. Better to label 20 well |
| Copied notes say "added by you" | Copied notes say "added by us, please confirm" | The client reads the copy, so "you" would mean the wrong person |

Also list anything in section 4 that was not finished, and why.

## 7. Three major improvements for Round 3

These are the three we named in Round 1.

**1. Proof chain.** The freelancer pastes the client's reply, and every decision it answers moves to
Confirmed, quoting the reply. BriefReady then writes a short recap for the client to answer YES to, so
both sides have a written agreement. *Passes when:* across 12 test replies, nothing is confirmed
without a quote from the reply, and at least 80% of answered decisions are picked up.

**2. Only the client confirms.** Paste a whole WhatsApp chat. The freelancer's own suggestions are
marked "You proposed" and never become facts, and a bare "ok" to two suggestions settles neither.
*Passes when:* across 8 test chats, nothing is confirmed from the freelancer's lines.

**3. Questions the client answers.** Questions in English, Hinglish or Tanglish, with one-line answer
choices, as a chat message or an email. *Passes when:* at least 4 of 5 test freelancers send them
without big changes, and two native speakers approve every translation.

## Who built what

Each person writes their own, in their own words. Role must be one of: Backend, Frontend, AI / ML, Design / UI-UX,
Product / Research, Presentation / Demo. It is printed on the certificate.

| Person | Role | What I built |
|---|---|---|
| Naveed Arshad A (team leader) | TO FILL IN | TO FILL IN |
| Ajith K | TO FILL IN | TO FILL IN |
| Praveen Kumar S | TO FILL IN | TO FILL IN |

## What test users told us

TO FILL IN, with real results only: how many people, how many finished without help, how long it took, what
confused them, and what we fixed.

## Final checks

- [ ] Every link opens in a private window, without signing in
- [ ] The PDF link is set to "Anyone with the link can view"
- [ ] The source-code page shows commits from both builders
