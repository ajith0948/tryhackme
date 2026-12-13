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

const pasteBox = (page: Page) => page.getByRole("textbox", { name: "Your client's message" });
const replyBox = (page: Page) => page.getByRole("textbox", { name: "Client replied?" });
const reviewTab = (page: Page) => page.getByRole("tab", { name: "Review", exact: true });
const summary = (page: Page) => page.getByRole("list", { name: /^Summary:/ });
const chatSelect = (page: Page) => page.getByRole("combobox", { name: "Chat", exact: true });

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
  await expect(page.locator("#verdict-title")).toHaveText("Not ready yet");
  await expect(page.getByText("When the client answers, paste the reply under their message.")).toBeVisible();

  await page.getByRole("button", { name: "Add the client's reply", exact: true }).click();
  await expect(replyBox(page)).toBeFocused();
  await replyBox(page).fill(REPLY);
  await page.getByRole("button", { name: "Update review", exact: true }).click();

  // While the reply is checked the old result stays, with a status line.
  await expect(page.getByRole("status").filter({ hasText: "Checking the reply…" })).toBeVisible();
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("Reviewing…");
  release();

  // One request: the first message and the reply, a blank line apart.
  await expect(page.locator("#verdict-title")).toHaveText("Nearly there");
  expect(sent).toEqual([BAKERY, `${BAKERY}\n\n${REPLY}`]);

  await expect(page.getByRole("heading", { name: /^Review finished\. Nearly there\. 9 confirmed, 5 unclear, 2 missing\./ })).toBeFocused();
  const message = page.getByRole("region", { name: "Your client's message" });
  await expect(message.getByRole("heading", { name: "Client's reply", exact: true })).toBeVisible();
  // Highlights work in both the first message and the reply.
  await expect(message.locator("#highlight-p2")).toHaveText("online ordering");
  await expect(message.locator("#highlight-r3")).toHaveText("My son will keep the items and prices up to date");

  await expect(page.getByText("Ask 2 more questions before you start.")).toBeVisible();
  await expect(page.getByText("From the reply: 5 confirmed, 1 unclear.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Confirmed from the reply" }).getByRole("listitem")).toHaveCount(5);
  await expect(replyBox(page)).toHaveValue("");
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("2 questions to ask");

  await page.getByRole("button", { name: "Copy questions", exact: true }).click();
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  expect(copied.startsWith("Thanks for your answers! A few more questions before I start:")).toBe(true);
});

test("a reply that answers everything shows Good to go", async ({ page }) => {
  const sent = await fakeReview(page, (text) => (text === BAKERY ? EXPECTED_BAKERY : ALL_ANSWERED));
  await reviewBakery(page);

  await replyBox(page).fill(FULL_REPLY);
  await replyBox(page).press("Control+Enter");

  await expect(page.locator("#verdict-title")).toHaveText("Good to go");
  expect(sent[1]).toBe(`${BAKERY}\n\n${FULL_REPLY}`);
  await expect(page.getByText("No questions left to ask. Check the brief, then start the work.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See the questions" })).toHaveCount(0);
  await expect(chatEntry(page, BAKERY_TITLE)).toContainText("Good to go");

  await page.getByRole("button", { name: "See the brief", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Brief & checklist", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("delete a chat, then Undo brings it back", async ({ page }) => {
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  await openChat(page, BAKERY_TITLE);
  await expect(reviewTab(page)).toBeVisible();

  if (isPhone(page)) await page.getByRole("button", { name: "Delete this chat", exact: true }).click();
  else await page.getByRole("button", { name: `Delete chat: ${BAKERY_TITLE}`, exact: true }).click();

  await expect(page.getByText("Chat deleted")).toBeVisible();
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
  // The other chat opens in its place.
  await expect(pasteBox(page)).toHaveValue(GYM);

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(1);
  await expect(summary(page)).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(1);
});

test("on a phone the Chat select switches chats, and nothing is wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fakeReview(page, () => EXPECTED_BAKERY);
  await reviewBakery(page);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  await expect(chatSelect(page).locator("option")).toHaveCount(2);
  await expect(chatSelect(page).locator("option").first()).toHaveText(`${GYM_TITLE} · Not reviewed yet`);
  await expect(chatSelect(page).locator("option").nth(1)).toHaveText(`${BAKERY_TITLE} · 7 questions to ask`);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await chatSelect(page).selectOption({ label: `${BAKERY_TITLE} · 7 questions to ask` });
  await expect(reviewTab(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText("Sweet Crumbs");
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await chatSelect(page).selectOption({ label: `${GYM_TITLE} · Not reviewed yet` });
  await expect(pasteBox(page)).toHaveValue(GYM);
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);
});
