import { expect, test, type Locator, type Page } from "@playwright/test";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "../../src/contract/expected";
import { SAMPLES } from "../../src/contract/samples";
import type { Point, Question, ReviewResult } from "../../src/contract";

/** Several chats, and the client's reply. See docs/CHATS.md. Every test fakes /api/review, so no AI is used. */

const BAKERY = SAMPLES[1].text;
const VAGUE = SAMPLES[0].text;
/** chatTitle() of the bakery message: the greeting dropped, cut at a space before 40 characters. */
const BAKERY_TITLE = "Need a website for my bakery Sweet…";
const VAGUE_TITLE = "Build a modern website quickly";
const GYM = "Hello, we need a logo for our gym.";
const GYM_TITLE = "We need a logo for our gym.";

const REPLY =
  "Customers pay online by UPI and collect the order from the shop. My son will keep the items and prices up to date. " +
  "We need Home, Menu, Order, About and Contact pages. We need it live by 1 November 2026. " +
  "The text we can write ourselves, maybe.";

const FULL_REPLY =
  "Customers pay online by UPI and collect the order from the shop. My son will keep the items and prices up to date. " +
  "We need Home, Menu, Order, About and Contact pages. We need it live by 1 November 2026. " +
  "We will write the text and send the logo. It is done when people can order from their phones. " +
  "We already have the domain sweetcrumbs.in and hosting.";

type Found = [label: "confirmed" | "unclear", category: Point["category"], decision: Point["decision"], title: string, quote: string];

/** What the engine would find in the reply. Every quote is the client's own words, inside the reply. */
const FOUND: Found[] = [
  ["confirmed", "features", "ordering-payment", "Online payment by UPI", "pay online by UPI"],
  ["confirmed", "features", "ordering-delivery", "Pickup from the shop", "collect the order from the shop"],
  ["confirmed", "responsibilities", "ordering-upkeep", "Client's son keeps items and prices up to date", "My son will keep the items and prices up to date"],
  ["confirmed", "deliverables", "size", "Pages: Home, Menu, Order, About, Contact", "Home, Menu, Order, About and Contact pages"],
  ["confirmed", "dates", "deadline", "Deadline: 1 November 2026", "1 November 2026"],
  ["unclear", "responsibilities", "content", "Who writes the text", "The text we can write ourselves, maybe"],
];

const FOUND_ALL: Found[] = [
  ...FOUND.slice(0, 5),
  ["confirmed", "responsibilities", "content", "Client writes the text and sends the logo", "We will write the text and send the logo"],
  ["confirmed", "deliverables", "done", "Done when people can order from their phones", "It is done when people can order from their phones"],
  ["confirmed", "responsibilities", "hosting", "Client has the domain and hosting", "We already have the domain sweetcrumbs.in and hosting"],
];

/**
 * A result for the bakery message plus the client's reply, the way the engine returns it: `original` is the whole
 * conversation (message, blank line, reply), so the reply's quotes start after the first message.
 */
function replyResult(reply: string, found: Found[], questions: Question[], moreQuestions: Question[]): ReviewResult {
  const original = `${BAKERY}\n\n${reply}`;
  const replyStart = BAKERY.length + 2;
  const fromReply: Point[] = found.map(([label, category, decision, title, text], index) => {
    const start = original.indexOf(text, replyStart);
    if (start < 0) throw new Error(`Not in the reply: ${text}`);
    const reason = label === "confirmed" ? "Stated in the client's own words." : "People can read this differently.";
    return { id: `r${index + 1}`, label, category, decision, title, reason, quote: { text, start, end: start + text.length }, exclusion: false };
  });
  const answered = new Set(found.map(([, , decision]) => decision));
  const earlier = EXPECTED_BAKERY.points.filter((point) => point.label !== "missing" || !answered.has(point.decision));
  const points = (["confirmed", "unclear", "missing"] as const).flatMap((label) =>
    [...earlier, ...fromReply].filter((point) => point.label === label),
  );
  const count = (label: Point["label"]) => points.filter((point) => point.label === label).length;
  return {
    ...EXPECTED_BAKERY,
    original,
    summary: { confirmed: count("confirmed"), unclear: count("unclear"), missing: count("missing") },
    receipt: { proposed: 9 + found.length, verified: 8 + found.length, rejected: EXPECTED_BAKERY.receipt!.rejected, downgraded: [] },
    points,
    questions,
    moreQuestions,
  };
}

/**
 * After REPLY: 5 points confirmed from the reply, 2 questions left. The earlier Unclear "Number of pages" and
 * "Deadline" are now answered (the reply confirmed both, and no question asks about them).
 */
const AFTER_REPLY = replyResult(
  REPLY,
  FOUND,
  [
    { id: "q1", text: 'You said "The text we can write ourselves, maybe". Who will write the text, and who provides the logo?', decisions: ["content"] },
    { id: "q2", text: "What needs to be true for you to call it finished?", decisions: ["done"] },
  ],
  EXPECTED_BAKERY.moreQuestions,
);

const ALL_ANSWERED = replyResult(FULL_REPLY, FOUND_ALL, [], []);

/** The follow-up questions, as "Copy questions" puts them on the clipboard. */
function followUpText(questions: { text: string }[]): string {
  // One question is sent without a number, and the opening says "one".
  if (questions.length === 1) return ["Thanks for your answers! One more question before I start:", questions[0].text, "Thank you!"].join("\n\n");
  const numbered = questions.map((question, index) => `${index + 1}. ${question.text}`).join("\n");
  return ["Thanks for your answers! A few more questions before I start:", numbered, "Thank you!"].join("\n\n");
}

/** The questions as the verdict card shows them: each with its own number, counted from 1. */
const numbered = (questions: { text: string }[]) => questions.map((question, index) => `${index + 1}. ${question.text}`);

/** Answers /api/review with the result for the text sent, and keeps every text sent, in order. */
async function fakeReview(page: Page, answer: (text: string) => ReviewResult) {
  const sent: string[] = [];
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    sent.push(text);
    await route.fulfill({ json: answer(text) });
  });
  return sent;
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const overflowPx = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clipboard = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");

const pasteBox = (page: Page) => page.getByRole("textbox", { name: "Your client's message" });
const replyBox = (page: Page) => page.getByRole("textbox", { name: "Client replied?" });
const openReplyButton = (page: Page) => page.getByRole("button", { name: "Client replied? Add their reply", exact: true });
const reviewTab = (page: Page) => page.getByRole("tab", { name: "Review", exact: true });
const summary = (page: Page) => page.getByRole("list", { name: /^Summary:/ });
const chatSelect = (page: Page) => page.getByRole("combobox", { name: "Chat", exact: true });
const verdictCard = (page: Page) => page.locator('section[aria-labelledby="verdict-title"]');
const verdictTitle = (page: Page) => page.locator("#verdict-title");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const undoButton = (page: Page) => page.getByRole("button", { name: "Undo", exact: true });

/** A chat in the list: its row in the sidebar on a laptop, its option in the Chat select on a phone. */
function chatEntry(page: Page, title: string): Locator {
  if (isPhone(page)) return chatSelect(page).locator("option").filter({ hasText: title });
  return page.getByRole("navigation", { name: /^chats$/i }).getByRole("button", { name: new RegExp(`^${escape(title)}`) });
}

async function openChat(page: Page, title: string) {
  if (isPhone(page)) {
    const label = await chatEntry(page, title).textContent();
    await chatSelect(page).selectOption({ label: label ?? title });
  } else {
    await chatEntry(page, title).click();
  }
}

async function reviewBakery(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(reviewTab(page)).toBeVisible();
}

/** Opens the reply box with its own button, pastes the reply and presses Update review. */
async function sendReply(page: Page, reply: string) {
  await openReplyButton(page).click();
  await expect(replyBox(page)).toBeFocused();
  await replyBox(page).fill(reply);
  await page.getByRole("button", { name: "Update review", exact: true }).click();
}

/** A bakery chat and a gym chat, with the bakery open and reviewed. */
async function twoChatsBakeryOpen(page: Page) {
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  await openChat(page, BAKERY_TITLE);
  await expect(reviewTab(page)).toBeVisible();
}

/** Undo with the keyboard only: Alt+T jumps to the toast (sonner's shortcut), Tab reaches Undo, Enter presses it. */
async function undoByKeyboard(page: Page) {
  await expect(undoButton(page)).toBeVisible();
  await page.keyboard.press("Alt+KeyT");
  for (let i = 0; i < 5; i++) {
    if (await undoButton(page).evaluate((button) => button === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(undoButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
}

/** Focus is on `target`, and stays there once the toast has gone (sonner gives focus back when it closes). */
async function expectFocusStays(page: Page, target: Locator) {
  await expect(target).toBeFocused();
  await expect(toast(page)).toHaveCount(0);
  // A moment more, for anything that would still move focus after the toast's exit animation.
  await page.waitForTimeout(500);
  await expect(target).toBeFocused();
}

test("two chats: each keeps its own message, result and tab", async ({ page }) => {
  // The second chat's review waits until the test lets it finish, to switch chats while it runs.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    if (text === VAGUE) await held;
    await route.fulfill({ json: text === BAKERY ? EXPECTED_BAKERY : EXPECTED_VAGUE });
  });
  await reviewBakery(page);
  await page.getByRole("tab", { name: "Questions", exact: true }).click();

  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(pasteBox(page)).toBeFocused();
  await expect(pasteBox(page)).toHaveValue("");
  await pasteBox(page).fill(VAGUE);
  await expect(chatEntry(page, VAGUE_TITLE)).toContainText("Not reviewed yet");
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("7 questions to ask");

  // Back to the bakery: its result and the tab it was on are still there.
  await openChat(page, BAKERY_TITLE);
  await expect(page.getByRole("status").filter({ hasText: `Opened ${BAKERY_TITLE}` })).toBeAttached();
  if (!isPhone(page)) await expect(chatEntry(page, BAKERY_TITLE)).toBeFocused();
  await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
  await expect(page.getByRole("tab", { name: "Questions", exact: true })).toHaveAttribute("aria-selected", "true");

  // The other chat still has what was typed. Review it, and switch away while it runs.
  await openChat(page, VAGUE_TITLE);
  await expect(pasteBox(page)).toHaveValue(VAGUE);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(chatEntry(page, VAGUE_TITLE)).toContainText("Reviewing…");
  await openChat(page, BAKERY_TITLE);
  await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");

  // Opening the chat that is still being reviewed, or getting its result, leaves the cursor on the list.
  await openChat(page, VAGUE_TITLE);
  await expect(page.getByRole("heading", { name: "Reviewing your message" })).toBeAttached();
  if (!isPhone(page)) await expect(chatEntry(page, VAGUE_TITLE)).toBeFocused();
  release();
  await expect(summary(page)).toHaveAccessibleName("Summary: 1 confirmed, 2 unclear, 6 missing");
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText(VAGUE);
  if (!isPhone(page)) await expect(chatEntry(page, VAGUE_TITLE)).toBeFocused();

  await openChat(page, BAKERY_TITLE);
  await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText("Sweet Crumbs");
});

test("the client's reply is checked together with the first message", async ({ page }) => {
  const sent: string[] = [];
  let release = () => {};
  const replyHeld = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    const turn = sent.push(text);
    if (turn > 1) await replyHeld;
    await route.fulfill({ json: turn > 1 ? AFTER_REPLY : EXPECTED_BAKERY });
  });
  await reviewBakery(page);
  await expect(verdictTitle(page)).toHaveText("Not ready yet");
  await expect(verdictCard(page)).toContainText(
    "Ask these 7 questions first. When the client answers, paste their reply under their message.",
  );

  // The reply box waits behind one button until it is needed.
  await expect(replyBox(page)).toHaveCount(0);
  await expect(openReplyButton(page)).toBeVisible();
  await page.getByRole("button", { name: "Add the client's reply", exact: true }).click();
  await expect(replyBox(page)).toBeFocused();
  await replyBox(page).fill(REPLY);
  await page.getByRole("button", { name: "Update review", exact: true }).click();

  // While the reply is checked the old result stays, with a status line, and the reply cannot change.
  await expect(page.getByRole("status").filter({ hasText: "Checking the reply…" })).toBeVisible();
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("Checking the reply…");
  await expect(replyBox(page)).toHaveAttribute("readonly", "");
  release();

  // One request: the first message and the reply, a blank line apart.
  await expect(verdictTitle(page)).toHaveText("Nearly there");
  expect(sent).toEqual([BAKERY, `${BAKERY}\n\n${REPLY}`]);

  await expect(
    page.getByRole("heading", {
      name: "Review finished. Nearly there. 9 confirmed, 5 unclear (2 answered in the reply), 2 missing.",
      exact: true,
    }),
  ).toBeFocused();
  await expect(verdictCard(page)).toContainText("Ask 2 more questions, then you're good to go.");
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("2 questions to ask");

  // The message card labels each message. On a phone the closed view shows the newest reply.
  const message = page.getByRole("region", { name: "Your client's message" });
  await expect(message.getByRole("heading", { name: "Client's reply", exact: true })).toBeVisible();
  if (isPhone(page)) {
    await expect(message.getByRole("heading", { name: "Client's first message", exact: true })).toBeHidden();
    await message.getByRole("button", { name: "Show the whole conversation", exact: true }).click();
    await expect(message.getByRole("button", { name: "Show less", exact: true })).toBeVisible();
  }
  await expect(message.getByRole("heading", { name: "Client's first message", exact: true })).toBeVisible();
  // Highlights work in both the first message and the reply.
  await expect(message.locator("#highlight-p2")).toHaveText("online ordering");
  await expect(message.locator("#highlight-r3")).toHaveText("My son will keep the items and prices up to date");

  // The reply box is closed again, and empty when opened.
  await expect(replyBox(page)).toHaveCount(0);
  await openReplyButton(page).click();
  await expect(replyBox(page)).toBeFocused();
  await expect(replyBox(page)).toHaveValue("");
});

test("after a reply, the verdict lists what was answered and what is still to ask, and copies the follow-up", async ({ page }) => {
  await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : AFTER_REPLY));
  await reviewBakery(page);
  // Before any reply there is nothing "answered in the reply".
  await expect(page.getByText("Answered in the reply")).toHaveCount(0);

  await sendReply(page, REPLY);
  await expect(verdictTitle(page)).toHaveText("Nearly there");
  const card = verdictCard(page);

  // What the reply settled: one row per topic, in plain words, the topic never said twice. 4 rows, then the rest.
  await expect(card.getByRole("heading", { name: "Answered in the reply", exact: true })).toBeVisible();
  const answered = card.locator("ul > li");
  await expect(answered).toHaveText([
    "Payment: Online payment by UPI",
    "Delivery or pickup: Pickup from the shop",
    "Updates: Client's son keeps items and prices up to date",
    "Pages: Home, Menu, Order, About, Contact",
  ]);
  const more = card.getByRole("button", { name: "Show 1 more", exact: true });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.click();
  await expect(answered).toHaveCount(5);
  await expect(answered.nth(4)).toHaveText("Deadline: 1 November 2026");
  await expect(card.getByRole("button", { name: "Show less", exact: true })).toHaveAttribute("aria-expanded", "true");

  // What is left: the questions, numbered. No raw counts in the card.
  await expect(card.getByRole("heading", { name: "Still to ask", exact: true })).toBeVisible();
  await expect(card.locator("ol > li")).toHaveText(numbered(AFTER_REPLY.questions));
  await expect(card.getByText(/^and \d+ more$/)).toHaveCount(0);
  await expect(card).not.toContainText("confirmed");

  // The main button copies the follow-up, opening with a thank-you. The button keeps its name; the toast says Copied.
  const copy = card.getByRole("button", { name: "Copy questions", exact: true });
  await copy.click();
  await expect(copy).toContainText("Copied");
  await expect(toast(page).filter({ hasText: "Copied" })).toHaveCount(1);
  expect(await clipboard(page)).toBe(followUpText(AFTER_REPLY.questions));

  // One question left: the words say one.
  await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await expect(card).toContainText("Ask 1 more question, then you're good to go.");
  const copyOne = card.getByRole("button", { name: "Copy question", exact: true });
  await expect(copyOne).toBeVisible();
  // The one left reads "1.", not "2.": the numbers are counted again after a question goes.
  await expect(card.locator("ol > li")).toHaveText(numbered(AFTER_REPLY.questions.slice(1)));
  await copyOne.click();
  await expect.poll(() => clipboard(page)).toBe(followUpText(AFTER_REPLY.questions.slice(1)));

  // The list emptied by hand: the More questions are what is left to ask, and what is copied.
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await expect(verdictTitle(page)).toHaveText("Nearly there");
  await expect(card.locator("ol > li")).toHaveText(numbered(AFTER_REPLY.moreQuestions.slice(0, 3)));
  await card.getByRole("button", { name: "Copy questions", exact: true }).click();
  await expect.poll(() => clipboard(page)).toBe(followUpText(AFTER_REPLY.moreQuestions));

  // "See all questions" opens the Questions tab and puts focus on its heading.
  await page.getByRole("tab", { name: "Review", exact: true }).click();
  await card.getByRole("button", { name: "See all questions", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Questions", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Questions for your client" })).toBeFocused();
});

test("an Unclear point the reply answered says so, comes last, and is counted in the summary", async ({ page }) => {
  await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : AFTER_REPLY));
  await reviewBakery(page);
  await sendReply(page, REPLY);
  await expect(verdictTitle(page)).toHaveText("Nearly there");

  await expect(summary(page)).toHaveAccessibleName("Summary: 9 confirmed, 5 unclear (2 answered in the reply), 2 missing");
  await expect(summary(page).getByText("2 answered in the reply", { exact: true })).toBeVisible();

  const unclear = page.getByRole("region", { name: "Unclear" });
  const cards = unclear.getByRole("listitem");
  // The points still open first, then the two the reply answered.
  await expect(cards.getByRole("heading", { level: 4 })).toHaveText([
    "Look and feel",
    "Budget",
    "Who writes the text",
    "Number of pages",
    "Deadline",
  ]);
  const tagged = cards.filter({ hasText: "Answered in the reply" });
  await expect(tagged).toHaveCount(2);
  await expect(tagged.getByRole("heading", { level: 4 })).toHaveText(["Number of pages", "Deadline"]);
  await expect(cards.filter({ hasText: "Look and feel" })).not.toContainText("Answered in the reply");
  // Confirmed points never get the tag.
  await expect(page.getByRole("region", { name: "Confirmed" })).not.toContainText("Answered in the reply");
});

test("a reply that answers everything shows You're good to go", async ({ page }) => {
  const sent = await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : ALL_ANSWERED));
  await reviewBakery(page);

  await openReplyButton(page).click();
  await expect(replyBox(page)).toBeFocused();
  await replyBox(page).fill(FULL_REPLY);
  await replyBox(page).press("Control+Enter");

  await expect(verdictTitle(page)).toHaveText("You're good to go");
  expect(sent[1]).toBe(`${BAKERY}\n\n${FULL_REPLY}`);
  const card = verdictCard(page);
  await expect(card).toContainText("The reply answered everything. Check the brief, then start the work.");
  await expect(card.getByRole("heading", { name: "Still to ask" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "See all questions" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: /^Copy question/ })).toHaveCount(0);
  await expect(card.locator("ul > li")).toHaveCount(4);
  await expect(card.getByRole("button", { name: "Show 4 more", exact: true })).toBeVisible();
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("Good to go");

  await card.getByRole("button", { name: "Copy brief", exact: true }).click();
  await expect.poll(() => clipboard(page)).toMatch(/^PROJECT BRIEF\n/);

  await card.getByRole("button", { name: "See the brief", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Brief & checklist", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Project brief", exact: true })).toBeFocused();
});

test("while 'Your edits will be lost' is asked, the reply cannot change, and an emptied reply is never sent", async ({ page }) => {
  const sent = await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : AFTER_REPLY));
  await reviewBakery(page);
  // An edit, so Update review asks first.
  await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();

  await sendReply(page, REPLY);
  const confirm = page.getByRole("alert").filter({ hasText: "Update review? Your edits will be lost." });
  await expect(confirm).toBeVisible();

  // Typing cannot empty the box while the question is open.
  await expect(replyBox(page)).toHaveAttribute("readonly", "");
  await replyBox(page).focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await expect(replyBox(page)).toHaveValue(REPLY);

  // Something empties it anyway (a script, an extension). Confirming must then send nothing.
  await replyBox(page).evaluate((box: HTMLTextAreaElement) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(replyBox(page)).toHaveValue("");
  await confirm.getByRole("button", { name: "Update review", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(sent).toEqual([BAKERY]);
  await expect(page.getByRole("status").filter({ hasText: "Checking the reply…" })).toHaveCount(0);
  await expect(verdictTitle(page)).toHaveText("Not ready yet");
  await expect(page.getByRole("button", { name: "Update review", exact: true })).toBeDisabled();
  // The edit is still there.
  await expect(page.getByRole("button", { name: /^Remove question \d+$/ })).toHaveCount(6);

  // A real reply, confirmed, is sent once.
  await replyBox(page).fill(REPLY);
  await page.getByRole("button", { name: "Update review", exact: true }).click();
  await confirm.getByRole("button", { name: "Update review", exact: true }).click();
  await expect(verdictTitle(page)).toHaveText("Nearly there");
  expect(sent).toEqual([BAKERY, `${BAKERY}\n\n${REPLY}`]);
});

test("delete the open chat, then Undo brings it back and puts focus on it", async ({ page }) => {
  await twoChatsBakeryOpen(page);

  if (isPhone(page)) await page.getByRole("button", { name: "Delete this chat", exact: true }).click();
  else await page.getByRole("button", { name: `Delete chat: ${BAKERY_TITLE}`, exact: true }).click();

  await expect(toast(page)).toContainText("Chat deleted");
  await expect(toast(page)).toContainText(BAKERY_TITLE);
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
  // The other chat opens in its place.
  await expect(pasteBox(page)).toHaveValue(GYM);

  await undoButton(page).click();
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(1);
  // It was the open chat, so it opens again.
  await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(1);

  // Focus: the restored chat's row on a laptop, the Chat select on a phone. Never the Delete button.
  if (isPhone(page)) {
    await expectFocusStays(page, chatSelect(page));
    await expect(chatSelect(page).locator("option:checked")).toContainText(BAKERY_TITLE);
    await expect(page.getByRole("button", { name: "Delete this chat", exact: true })).not.toBeFocused();
  } else {
    await expectFocusStays(page, chatEntry(page, BAKERY_TITLE));
  }
});

test("Undo by keyboard: focus lands on the chat that came back", async ({ page }) => {
  await twoChatsBakeryOpen(page);

  if (isPhone(page)) {
    // On a phone only the open chat can be deleted.
    const remove = page.getByRole("button", { name: "Delete this chat", exact: true });
    await remove.focus();
    await page.keyboard.press("Enter");
    await expect(toast(page)).toContainText("Chat deleted");
    await undoByKeyboard(page);
    await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(1);
    await expectFocusStays(page, chatSelect(page));
    await expect(remove).not.toBeFocused();
    await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
    expect(await chatSelect(page).locator("option").count()).toBe(2);
  } else {
    // A chat that is not open: Tab from its row to its delete button.
    await chatEntry(page, GYM_TITLE).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: `Delete chat: ${GYM_TITLE}`, exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(toast(page)).toContainText(GYM_TITLE);
    await expect(chatEntry(page, GYM_TITLE)).toHaveCount(0);
    await undoByKeyboard(page);
    await expect(chatEntry(page, GYM_TITLE)).toHaveCount(1);
    await expectFocusStays(page, chatEntry(page, GYM_TITLE));
    // It was not the open chat, so the bakery stays open.
    await expect(chatEntry(page, BAKERY_TITLE)).toHaveAttribute("aria-current", "true");
    await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
  }
});

test("on a phone the Chat select switches chats, and nothing is wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  // The select has a row of its own, with the open chat's status under it, then New chat and Delete.
  const select = chatSelect(page);
  await expect(select).toHaveAccessibleDescription("7 questions to ask");
  const box = (await select.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(300);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const name of ["New chat", "Delete this chat"]) {
    const button = page.getByRole("button", { name, exact: true });
    const size = (await button.boundingBox())!;
    expect(size.height, name).toBeGreaterThanOrEqual(44);
    expect(size.y, `${name} sits under the select`).toBeGreaterThan(box.y + box.height);
  }
  await expect(page.getByRole("button", { name: "Delete this chat", exact: true })).toHaveText("Delete");

  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  await expect(select.locator("option")).toHaveCount(2);
  await expect(select.locator("option").first()).toHaveText(`${GYM_TITLE} · Not reviewed yet`);
  await expect(select.locator("option").nth(1)).toHaveText(`${BAKERY_TITLE} · 7 questions to ask`);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await select.selectOption({ label: `${BAKERY_TITLE} · 7 questions to ask` });
  await expect(reviewTab(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText("Sweet Crumbs");
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await select.selectOption({ label: `${GYM_TITLE} · Not reviewed yet` });
  await expect(pasteBox(page)).toHaveValue(GYM);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);
});

test("the numbers under Still to ask start at 1 after a question is removed", async ({ page }) => {
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  const card = verdictCard(page);
  const rows = card.locator("ol > li");
  await expect(rows).toHaveText(numbered(EXPECTED_BAKERY.questions.slice(0, 3)));

  // Remove the first, then another: the list is counted again each time, not left as 2, 3, 4.
  await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await expect(rows).toHaveText(numbered(EXPECTED_BAKERY.questions.slice(1, 4)));
  await expect(rows.first()).toHaveText(/^1\. /);
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await expect(rows).toHaveText(numbered(EXPECTED_BAKERY.questions.slice(2, 5)));
  await expect(rows.first()).toHaveText(/^1\. /);

  // The numbers are what Copy questions puts on the clipboard.
  await card.getByRole("button", { name: "Copy questions", exact: true }).click();
  await expect.poll(() => clipboard(page)).toContain(`\n\n1. ${EXPECTED_BAKERY.questions[2].text}\n2. `);
});

test("a short real answer can be sent, and a bare 'ok' cannot", async ({ page }) => {
  const sent = await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : AFTER_REPLY));
  await reviewBakery(page);
  await openReplyButton(page).click();
  const update = page.getByRole("button", { name: "Update review", exact: true });
  const notAnAnswer = page.getByText("This doesn't look like an answer yet.");

  for (const answer of ["UPI only", "UPI", "30000 rupees", "5 pages", "No delivery", "1 Nov"]) {
    await replyBox(page).fill(answer);
    await expect(update, answer).toBeEnabled();
    await expect(notAnAnswer, answer).toHaveCount(0);
  }
  for (const answer of ["ok", "ok thanks", "sure", "yes that is all"]) {
    await replyBox(page).fill(answer);
    await expect(update, answer).toBeDisabled();
    await expect(notAnAnswer, answer).toBeVisible();
  }
  // Nothing typed: nothing to send, and nothing to complain about yet.
  await replyBox(page).fill("");
  await expect(update).toBeDisabled();
  await expect(notAnAnswer).toHaveCount(0);

  await replyBox(page).fill("UPI only");
  await update.click();
  await expect(verdictTitle(page)).toHaveText("Nearly there");
  expect(sent).toEqual([BAKERY, `${BAKERY}\n\nUPI only`]);
});

test("on a laptop a long reply does not squeeze the client's message", async ({ page }) => {
  test.skip(isPhone(page), "The two cards sit side by side on a laptop only.");
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  await openReplyButton(page).click();
  await replyBox(page).fill(`${REPLY} ${FULL_REPLY}`);
  const height = await replyBox(page).evaluate((box) => box.getBoundingClientRect().height);
  expect(height).toBeLessThanOrEqual(192);
  // The client's message keeps room for several lines.
  const message = page.getByRole("region", { name: "Your client's message" });
  const room = await message.getByText("Need a website for my bakery", { exact: false }).first().evaluate((line) => {
    let box: HTMLElement | null = line.parentElement;
    while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    return box ? box.clientHeight : 0;
  });
  expect(room).toBeGreaterThanOrEqual(150);
});

test("a reply that agrees and confirms nothing new does not contradict itself", async ({ page }) => {
  const reply = "Yes, all of that is right.";
  const agreed: ReviewResult = {
    ...EXPECTED_BAKERY,
    original: `${BAKERY}\n\n${reply}`,
    questions: [],
    moreQuestions: [],
  };
  await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : agreed));
  await reviewBakery(page);
  await sendReply(page, reply);

  await expect(verdictTitle(page)).toHaveText("You're good to go");
  const card = verdictCard(page);
  await expect(card).toContainText("Nothing left to ask. Check the brief, then start the work.");
  await expect(card).not.toContainText("The reply answered everything");
  await expect(card).not.toContainText("didn't confirm anything new");
});

test("an answered Unclear point does not also say it was not given, and an empty list drops the tip", async ({ page }) => {
  await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : AFTER_REPLY));
  await reviewBakery(page);
  await sendReply(page, REPLY);
  await expect(verdictTitle(page)).toHaveText("Nearly there");

  const tagged = page.getByRole("region", { name: "Unclear" }).getByRole("listitem").filter({ hasText: "Answered in the reply" });
  await expect(tagged).toHaveCount(2);
  await expect(tagged.first()).toContainText("The client answered this in their reply.");
  await expect(tagged.first()).not.toContainText("No exact");

  // With no question left, the tip about asking them goes too.
  await page.getByRole("tab", { name: "Questions", exact: true }).click();
  const tip = page.getByText("Ask these before you start.");
  await expect(tip).toBeVisible();
  for (let left = AFTER_REPLY.questions.length; left > 0; left--) {
    await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  }
  await expect(page.getByText("No questions left.")).toBeVisible();
  await expect(tip).toHaveCount(0);
});

test("the message box opens at the newest reply even when the reply arrived while another page was open", async ({ page }) => {
  test.skip(isPhone(page), "The message box scrolls on a laptop only.");
  const reply2 = "We also take cash when they pick up.";
  const second = replyResult(
    `${REPLY}\n\n${reply2}`,
    [...FOUND, ["confirmed", "features", "ordering-payment", "Cash on pickup", "cash when they pick up"]],
    AFTER_REPLY.questions,
    AFTER_REPLY.moreQuestions,
  );
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    if (text === BAKERY) return route.fulfill({ json: EXPECTED_BAKERY });
    if (text === `${BAKERY}\n\n${REPLY}`) return route.fulfill({ json: AFTER_REPLY });
    await held;
    return route.fulfill({ json: second });
  });
  await reviewBakery(page);
  await sendReply(page, REPLY);
  await expect(verdictTitle(page)).toHaveText("Nearly there");

  // The second reply is checked while the user reads How it works. Its answer comes in meanwhile.
  await openReplyButton(page).click();
  await replyBox(page).fill(reply2);
  await page.getByRole("button", { name: "Update review", exact: true }).click();
  await page.getByRole("button", { name: "How it works", exact: true }).click();
  release();
  await expect(chatEntry(page, BAKERY_TITLE)).not.toContainText("Checking the reply…");
  await page.getByRole("button", { name: "Review a message", exact: true }).click();
  await expect(verdictTitle(page)).toBeVisible();

  const label = page.getByRole("region", { name: "Your client's message" }).getByRole("heading", { name: "Client's reply 2", exact: true });
  await expect(label).toBeVisible();
  const state = await label.evaluate((heading) => {
    let box: HTMLElement | null = heading.parentElement;
    while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    if (!box) return { scrollTop: -1, inView: false };
    const at = heading.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    return { scrollTop: box.scrollTop, inView: at.top >= view.top && at.bottom <= view.bottom };
  });
  expect(state.scrollTop).toBeGreaterThan(0);
  expect(state.inView).toBe(true);
});

test("on the narrowest phone, no menu button breaks its words over two lines", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const buttons = page.locator("header").getByRole("navigation", { name: "Main" }).getByRole("button");
  await expect(buttons).toHaveCount(3);
  for (const label of await buttons.allTextContents()) {
    const lines = await buttons.filter({ hasText: label }).evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    });
    expect(lines, label).toBe(1);
  }
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);
});
