# Person 2 plan: the screen

> **For Claude:** work through the tasks in order with the `start` skill. Steps use checkboxes; tick
> finished tasks in `PROGRESS.md`. If the superpowers plugin is installed, `superpowers:executing-plans`
> also works.

**Goal:** a one-page site where anyone can paste a message, understand the review, edit it and copy it, without help.

**Architecture:** one client component holds the state and shows either the paste box or the result. All the
logic worth testing (highlights, edits, copied text) sits in plain functions in `src/lib/`. Until the engine
is joined, `/api/review` answers with demo data in the same shape.

**Tech stack:** Next.js 16.5, React 19, Tailwind CSS 4, shadcn/ui, Vitest, Playwright. Already installed.

**Read with this plan:** `SCREEN.md` (layout, colours, exact words, behaviour) and `src/contract/index.ts` (the
types).

## Constraints for every task

- Components go in `src/components/`, logic in `src/lib/`. Tests: `tests/unit/screen/` and `tests/e2e/`.
- Get the engine only through `POST /api/review` and `import { quickScan } from "@/plug/client"`. Never import
  from `src/mock/` or `src/engine/`.
- Show the client's text as plain text. Never use `dangerouslySetInnerHTML`.
- Never save the text anywhere, including `localStorage`.
- No pop-ups from the browser (`alert`, `confirm`).
- The shadcn/ui here is built on Base UI: use `render`, not `asChild`. Installed: button, tabs, textarea, card,
  badge, tooltip, sonner. Before writing Next.js code, check its guide in `node_modules/next/dist/docs/`.
- After each task, look at it yourself at 1280 and 360 pixels wide before ticking it.

## Easy mistakes to watch for

Each has a test below.

1. Overlapping quotes that repeat or lose some of the message (Task 3).
2. An edited line that still looks like the client said it (Task 4).
3. Text lost when the review fails (Tasks 2 and 7).
4. Copy blocked by the browser (Task 6).
5. Something too wide for a small phone (Task 7).

---

## Task 1: Paste screen, live on the internet

**Model:** Sonnet · **About:** 60 minutes · **Design:** "Before the review"

**Files:** create `review-app.tsx` and `paste-box.tsx`; change `src/app/page.tsx`, `src/app/layout.tsx` and
`src/app/globals.css`.

**Produces:** `ReviewApp` (the whole page), and `PasteBox` with props
`{ text: string; onChange(text: string): void; onReview(): void }`.

- [ ] **Step 1: Set up the page.** Title "BriefReady", description "Turn a vague client request into a brief your
  client has actually confirmed." In the layout, wrap the page in `TooltipProvider` and add `Toaster`. Put the
  colours in `globals.css`, on the shadcn variables (`--primary` and so on). Remove the dark theme: delete the
  `.dark` block and the dark `@custom-variant`, and pass `theme="light"` to `Toaster`
- [ ] **Step 2: Build the paste box,** with samples from `@/contract/samples` and warnings from `quickScan`
- [ ] **Step 3: Check it** with `npm run dev`: each sample fills the box, "Build a modern website quickly" lists
  both vague words, and "hi" keeps Review off. Until the join, every message except the first sample shows the
  bakery example
- [ ] **Step 4: Commit** `feat: paste screen`
- [ ] **STOP:** put it online. Ask first, then push branch `screen`, merge it into `main` (after `git pull`), push
  `main`, and go back to branch `screen`. Person 1 has already connected the project to Vercel, so it goes live by
  itself. Ask the user to open the live address in a private window: it must not ask for a login.

---

## Task 2: Send it for review

**Model:** Sonnet · **About:** 40 minutes · **Design:** "Working", "Banner", "Words on the screen"

**Files:** create `src/lib/review-client.ts`, `result-view.tsx` and `loading-view.tsx`; change `review-app.tsx`;
test `review-client.test.ts`.

**Produces:**

```ts
export type ReviewOutcome = { ok: true; result: ReviewResult } | { ok: false; message: string };
export function requestReview(text: string, fetcher?: typeof fetch): Promise<ReviewOutcome>; // never throws
```

`ReviewApp` has four states: `editing`, `working`, `done` and `failed`. `ResultView` takes
`{ result: ReviewResult; onStartAgain(): void }`.

- [ ] **Step 1: Write the tests, and see them fail**

```ts
const FAILED = "Something went wrong. Your text is still here.";

test("a good answer gives the result", async () => {
  const outcome = await requestReview("x", async () => Response.json(EXPECTED_VAGUE));
  expect(outcome).toEqual({ ok: true, result: EXPECTED_VAGUE });
});

test("the server's own message is shown", async () => {
  const outcome = await requestReview("x", async () =>
    Response.json({ error: { code: "too_long", message: "Trim this to the request itself." } }, { status: 400 }));
  expect(outcome).toEqual({ ok: false, message: "Trim this to the request itself." });
});

test.each([
  ["crashes", async () => new Response("oops", { status: 500 })],
  ["sends nonsense", async () => new Response("<html>")],
  ["cannot be reached", async () => { throw new TypeError("network"); }],
])("a server that %s is handled", async (_name, fetcher) => {
  expect(await requestReview("x", fetcher)).toEqual({ ok: false, message: FAILED });
});
```

- [ ] **Step 2: Write `requestReview`, with a 45-second limit, until the tests pass**
- [ ] **Step 3: Build the working, failed and done states.** For now, done can show just the banner and summary line
- [ ] **Step 4: Check the failures.** With demo data, a message containing `DEMO-LIMIT` or `DEMO-CRASH` fails on
  purpose. The text must still be in the box
- [ ] **Step 5: Commit** `feat: send a request for review`

---

## Task 3: Show the review

**Model:** Sonnet · **About:** 75 minutes · **Design:** "After the review", "Highlights", "Review tab", "Receipt"

**Files:** create `src/lib/highlight.ts`, `message-panel.tsx`, `summary-line.tsx`, `receipt-line.tsx` and
`review-tab.tsx`; change `result-view.tsx`; test `highlight.test.ts`.

**Produces:**

```ts
export interface Segment { text: string; point: Point | null }
export function buildSegments(original: string, points: Point[]): Segment[];
```

When two quotes overlap, the one that starts first keeps its highlight (the longer one, if they start
together). The other still appears in the Review tab.

- [ ] **Step 1: Write the tests, and see them fail**

```ts
test.each([["vague", EXPECTED_VAGUE], ["bakery", EXPECTED_BAKERY]])("%s: no text is lost", (_name, result) => {
  const segments = buildSegments(result.original, result.points);
  expect(segments.map((s) => s.text).join("")).toBe(result.original);
  expect(segments.filter((s) => s.point)).toHaveLength(result.summary.confirmed + result.summary.unclear);
});

test("overlapping quotes never repeat text", () => {
  const at = (id: string, start: number, end: number): Point =>
    ({ ...EXPECTED_VAGUE.points[0], id, quote: { text: "abcdef".slice(start, end), start, end } });
  const segments = buildSegments("abcdef", [at("late", 2, 5), at("first", 1, 4)]);
  expect(segments.map((s) => [s.text, s.point?.id ?? null])).toEqual([["a", null], ["bcd", "first"], ["ef", null]]);
});
```

- [ ] **Step 2: Write `buildSegments` until the tests pass**
- [ ] **Step 3: Build the message panel, summary, receipt, tabs and Review tab.** Hidden tabs are not on the page, so
  after switching tabs, wait for the new one before scrolling to a point
- [ ] **Step 4: Check it** with the bakery sample: 8 highlights, "Confirmed 4 · Unclear 4 · Missing 6", "Home
  delivery" crossed out in the receipt, and clicking works both ways
- [ ] **Step 5: Commit** `feat: show the review`

---

## Task 4: Edit the brief and checklist

**Model:** Sonnet · **About:** 60 minutes · **Design:** "Brief"

**Files:** create `src/lib/draft.ts`, `brief-tab.tsx` and `editable-line.tsx`; change `result-view.tsx`; test
`draft.test.ts`.

**Produces:**

```ts
export interface DraftLine { id: string; text: string; source: LineSource | "user"; quote: string | null }
export interface DraftField { id: BriefFieldId; heading: string; lines: DraftLine[] }
export interface DraftQuestion { id: string; text: string }
export interface Draft {
  brief: DraftField[];
  checklist: DraftLine[];
  questions: DraftQuestion[];
  moreQuestions: DraftQuestion[];
  edited: boolean;
}
export type DraftAction =
  | { type: "editLine" | "addLine"; list: BriefFieldId | "checklist"; id: string; text: string }
  | { type: "removeLine"; list: BriefFieldId | "checklist"; id: string }
  | { type: "editQuestion"; id: string; text: string }
  | { type: "removeQuestion" | "useQuestion"; id: string } // use: from moreQuestions to the end of questions
  | { type: "moveQuestion"; id: string; by: -1 | 1 };
export function createDraft(result: ReviewResult): Draft;
export function draftReducer(draft: Draft, action: DraftAction): Draft; // never changes the draft it was given
```

For `addLine`, the component makes the new `id` with `crypto.randomUUID()`. Saving an empty line or question removes
it. Saving the same text, or naming an id that does not exist, changes nothing. Every real change sets `edited`,
including moving a question.

- [ ] **Step 1: Write the tests, and see them fail**

```ts
const start = createDraft(EXPECTED_VAGUE);
const field = (draft: Draft, id: string) => draft.brief.find((f) => f.id === id)!;

test("an edited line no longer looks like the client's", () => {
  const draft = draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Shop" });
  expect(field(draft, "deliverables").lines[0]).toEqual({ id: "deliverables-1", text: "Shop", source: "user", quote: null });
  expect(draft.edited).toBe(true);
  expect(field(start, "deliverables").lines[0].source).toBe("client");
});

test("saving the same text changes nothing", () => {
  expect(draftReducer(start, { type: "editLine", list: "deliverables", id: "deliverables-1", text: "Website" })).toEqual(start);
});

test("lines can be added and removed", () => {
  const added = draftReducer(start, { type: "addLine", list: "checklist", id: "new", text: "Logo" });
  expect(added.checklist.at(-1)).toEqual({ id: "new", text: "Logo", source: "user", quote: null });
  expect(draftReducer(added, { type: "removeLine", list: "checklist", id: "new" }).checklist).toEqual(start.checklist);
  expect(draftReducer(added, { type: "editLine", list: "checklist", id: "new", text: " " }).checklist).toEqual(start.checklist);
});

test("questions can be moved, removed and added", () => {
  const ids = (draft: Draft) => draft.questions.map((q) => q.id);
  expect(ids(draftReducer(start, { type: "moveQuestion", id: "q2", by: -1 })).slice(0, 2)).toEqual(["q2", "q1"]);
  expect(ids(draftReducer(start, { type: "moveQuestion", id: "q1", by: -1 }))).toEqual(ids(start));
  expect(ids(draftReducer(start, { type: "removeQuestion", id: "q1" }))).not.toContain("q1");
  const used = draftReducer(start, { type: "useQuestion", id: "q8" });
  expect(ids(used).at(-1)).toBe("q8");
  expect(used.moreQuestions).toEqual([]);
});
```

- [ ] **Step 2: Write `draft.ts` until the tests pass**
- [ ] **Step 3: Build the Brief & checklist tab**
- [ ] **Step 4: Check it:** edit a client line and see "added by you"; press Escape and nothing changes
- [ ] **Step 5: Commit** `feat: editable brief and checklist`

---

## Task 5: Questions

**Model:** Sonnet · **About:** 30 minutes · **Design:** "Questions"

**Files:** create `questions-tab.tsx`; change `result-view.tsx`. The logic is already in `draft.ts`.

- [ ] **Step 1: Build the Questions tab.** After moving a question, keep the keyboard focus on its button
- [ ] **Step 2: Build "Start again",** which asks first only when `draft.edited` is true
- [ ] **Step 3: Check it** using the keyboard only: edit, move, remove, and add one from "More questions"
- [ ] **Step 4: Commit** `feat: questions`

---

## Task 6: Copy

**Model:** Sonnet · **About:** 30 minutes · **Design:** "Copy", "What gets copied"

**Files:** create `src/lib/copy-text.ts` and `copy-bar.tsx`; change `result-view.tsx`; test `copy-text.test.ts`.

**Produces:** `briefText(draft: Draft): string`, `checklistText(draft: Draft): string` and
`questionsText(draft: Draft): string`.

- [ ] **Step 1: Write the tests, and see them fail**

```ts
const start = createDraft(EXPECTED_VAGUE);

test("the brief shows its sources", () => {
  const text = briefText(start);
  expect(text.startsWith('PROJECT BRIEF\n\nDeliverables\n- Website ("website")\n\nPurpose and features\n- To be confirmed\n')).toBe(true);
  expect(text).toContain('- To be confirmed. The client said "quickly".');
});

test("the user's own words are always marked", () => {
  const draft = draftReducer(start, { type: "addLine", list: "checklist", id: "new", text: "Logo" });
  expect(checklistText(draft)).toBe(
    "DELIVERABLES CHECKLIST\n\n[ ] Website (pages to be confirmed)\n[ ] Logo (added by us, please confirm)");
});

test("the checklist can be empty", () => {
  expect(checklistText({ ...start, checklist: [] }))
    .toBe("DELIVERABLES CHECKLIST\n\nNothing is confirmed yet, so there is nothing to list.");
});

test("the questions are ready to send", () => {
  const text = questionsText({ ...start, questions: start.questions.slice(1, 2) });
  expect(text).toBe("Hi! A few quick questions before I start:\n\n1. Which pages do you need? A list of page names is enough.\n\nThank you!");
});
```

- [ ] **Step 2: Write `copy-text.ts` until the tests pass**
- [ ] **Step 3: Build the copy bar,** with the text box for when copying is blocked
- [ ] **Step 4: Check it:** paste each copy into Notepad
- [ ] **Step 5: Commit** `feat: copy`
- [ ] **STOP:** tell the user the screen is ready. Ask to push branch `screen`. When Person 1 is ready too, type
  `join` on Person 1's laptop.

---

## Task 7: Test the whole journey, and make it work on phones

**Model:** Sonnet · **About:** 60 minutes, after the first join · **Design:** "Everyone can use it"

**Files:** create `tests/e2e/journey.spec.ts`; fix what it finds.

First catch up with the joined version (`docs/JOIN.md`, step 8). This laptop has no Gemini key, so from now on it
always shows the quick check. That is normal: use the live link to see full reviews.

Run `npx playwright install chromium` once. `npm run e2e` tests a laptop and a phone size. If port 3000 is busy, run
`npm run dev -- -p 3100` yourself and set `SITE_URL` to `http://localhost:3100`.

- [ ] **Step 1: Write the tests.** Give each test its own `page.route("**/api/review", ...)` that returns
  `EXPECTED_BAKERY` (or fails on purpose), so tests are fast and do not use up the free AI limit:
  1. Full journey: click the bakery sample, Review, see "Online ordering" under Confirmed, edit a brief line, see
     "added by you", copy the questions, and check the clipboard starts with "Hi! A few quick questions"
  2. The review fails: the message shows, the text is still there, and Try again works
  3. Copying blocked (make `navigator.clipboard.writeText` fail): the text box appears
  4. At 360 pixels wide, before and after a review, the page is not wider than the screen
  5. Keyboard only: reach Review, start it, and change tabs
- [ ] **Step 2: Run them, and fix what fails**
- [ ] **Step 3: Try it on a real phone,** using the live link
- [ ] **Step 4: Commit** `test: the whole journey`

---

## Task 8: Documents for the submission

**Model:** Sonnet · **About:** 20 minutes, after the second join

**Files:** replace `README.md`; update `docs/SUBMISSION.md`.

- [ ] **Step 1: Write the README:** what BriefReady does and for whom, the live link, how to run it (`npm install`, add
  a Gemini key, `npm run dev`), a link to `docs/ARCHITECTURE.md`, known limits (from `docs/TESTING.md`), who built
  what, and what help we used (from `docs/SUBMISSION.md`)
- [ ] **Step 2: In `docs/SUBMISSION.md`,** ask the user which features work on the live link, and tick only those. Fill
  in both links, and check that "Changes from the original plan" is still true
- [ ] **Step 3: Commit** `docs: submission`

---

## Task 9: Final check

**Model:** Opus · **About:** 30 minutes, after the second join

- [ ] **Step 1: Be a judge.** Open the live link at laptop and phone size. Without reading any document, complete the
  journey with each sample and with a made-up message
- [ ] **Step 2: Go through `docs/PRODUCT.md`,** "The list that must work", and report anything that does not
- [ ] **Step 3: Fix what stops someone finishing the journey.** Leave the rest
- [ ] **Step 4: Commit** `fix: final screen review`
