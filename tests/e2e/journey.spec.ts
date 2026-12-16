import { expect, test, type Page } from "./fixtures";
import { EXPECTED_BAKERY, EXPECTED_VAGUE } from "../../src/contract/expected";
import { SAMPLES } from "../../src/contract/samples";
import type { ReviewResult } from "../../src/contract";

const FAILED = "Something went wrong. Your text is still here.";

/** Every test gives its own answer for /api/review, so tests are fast and never use the free AI limit. */
async function answerWith(page: Page, result: ReviewResult) {
  await page.route("**/api/review", (route) => route.fulfill({ json: result }));
}

async function reviewBakery(page: Page) {
  await answerWith(page, EXPECTED_BAKERY);
  await page.goto("/app");
  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Review", exact: true })).toBeVisible();
}

const overflowPx = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("a sample fills the box, Review is clickable, and the results show a message card and a results card", async ({ page }) => {
  await answerWith(page, EXPECTED_BAKERY);
  await page.goto("/app");
  const review = page.getByRole("button", { name: "Review", exact: true });
  await expect(review).toBeDisabled();

  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await expect(page.getByRole("textbox", { name: "Your client's message" })).toHaveValue(SAMPLES[1].text);
  await expect(review).toBeEnabled();
  await review.click();

  const message = page.getByRole("region", { name: "Your client's message" });
  const results = page.getByRole("region", { name: "Your project review" });
  await expect(message).toBeVisible();
  await expect(results).toBeVisible();
  await expect(message.getByRole("button", { name: "Start again", exact: true })).toBeVisible();
  await expect(results.getByRole("tab", { name: "Review", exact: true })).toBeVisible();
  await expect(results.getByRole("region", { name: "Confirmed" })).toBeVisible();

  // One column on every screen: the client's message comes first, our review under it.
  const a = await message.boundingBox();
  const b = await results.boundingBox();
  expect(b!.y).toBeGreaterThan(a!.y);
});

test("the whole journey: paste, review, edit, copy", async ({ page }) => {
  await reviewBakery(page);

  const confirmed = page.getByRole("region", { name: "Confirmed" });
  await expect(confirmed.getByText("Online ordering", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Summary" })).toHaveAccessibleName("Summary: 4 confirmed, 4 unclear, 6 missing");

  await page.getByRole("tab", { name: "Brief & checklist" }).click();
  await page.getByRole("button", { name: "Edit line: Online ordering", exact: true }).click();
  await page.getByRole("textbox", { name: "Edit line: Online ordering", exact: true }).fill("Online shop");
  await page.keyboard.press("Enter");
  await expect(page.getByText("added by you")).toBeVisible();

  // The verdict card holds the main button. It shows "Copied" for a moment but keeps its name for screen readers.
  const verdict = page.getByRole("region", { name: "Not ready yet" });
  const copyQuestions = verdict.getByRole("button", { name: "Copy questions", exact: true });
  await copyQuestions.click();
  await expect(copyQuestions).toContainText("Copied");
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  expect(copied.startsWith("Hi! A few quick questions")).toBe(true);
  expect(copied.endsWith("Thank you!")).toBe(true);

  // The copy bar above the tabs copies the brief with the user's edit.
  await page.locator("#copy-brief").click();
  await expect(page.locator("#copy-brief")).toContainText("Copied");
  await expect(page.locator("#copy-brief")).toHaveAccessibleName("Copy brief");
  const brief = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  expect(brief).toContain("- Online shop (added by us, please confirm)");
});

test("the first review says what to do next, and the reply box waits behind one button", async ({ page }) => {
  await reviewBakery(page);
  const verdict = page.getByRole("region", { name: "Not ready yet" });
  await expect(verdict).toContainText(
    "Ask these 7 questions first. When the client answers, paste their reply below.",
  );
  // The first 3 questions, then how many more.
  await expect(verdict.getByRole("heading", { name: "Still to ask", exact: true })).toBeVisible();
  await expect(verdict.locator("ol > li")).toHaveText(EXPECTED_BAKERY.questions.slice(0, 3).map((question, index) => `${index + 1}. ${question.text}`));
  await expect(verdict.getByText("and 4 more", { exact: true })).toBeVisible();
  await expect(verdict.getByText("Answered in the reply")).toHaveCount(0);

  // The reply bar is always at the bottom of the review.
  const reply = page.getByRole("textbox", { name: "Client replied?" });
  await expect(reply).toBeVisible();

  // Too short to be an answer: said plainly, and Update review stays off.
  await reply.fill("ok thanks");
  await expect(page.getByText("This doesn't look like an answer yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update review", exact: true })).toBeDisabled();
  await reply.fill("We need it live by 1 November 2026.");
  await expect(page.getByText("This doesn't look like an answer yet.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Update review", exact: true })).toBeEnabled();
});

test("the review fails: the text is still there and Try again works", async ({ page }) => {
  await page.route("**/api/review", (route) => route.fulfill({ status: 500, body: "oops" }));
  await page.goto("/app");
  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();

  await expect(page.getByRole("alert").filter({ hasText: FAILED })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your client's message" })).toHaveValue(SAMPLES[1].text);

  await page.unroute("**/api/review");
  await answerWith(page, EXPECTED_BAKERY);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Review", exact: true })).toBeVisible();
});

test("a message from the server is shown word for word", async ({ page }) => {
  await page.route("**/api/review", (route) =>
    route.fulfill({ status: 429, json: { error: { code: "rate_limited", message: "That's a lot of reviews. Please wait a minute." } } }),
  );
  await page.goto("/app");
  await page.getByRole("button", { name: "Five vague words" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That's a lot of reviews. Please wait a minute." })).toBeVisible();
});

test("copying is blocked: the text appears in a box to copy by hand", async ({ page }) => {
  await reviewBakery(page);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });
  // The copy bar's button (the verdict card has one too).
  await page.locator("#copy-questions").click();
  await expect(page.getByText("Copying is blocked here. Select the text below and copy it.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: /text to copy/ })).toHaveValue(/^Hi! A few quick questions/);
});

test("nothing is wider than a 360 pixel phone, before and after a review", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await answerWith(page, EXPECTED_BAKERY);
  await page.goto("/app");
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Tuition centre email" }).click();
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Questions", exact: true })).toBeVisible();

  for (const tab of ["Review", "Brief & checklist", "Questions"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    expect(await overflowPx(page), `${tab} tab`).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: /Checked by code/ }).click();
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);
});

test("keyboard only: reach Review, start it, change tabs", async ({ page }) => {
  await answerWith(page, EXPECTED_VAGUE);
  await page.goto("/app");

  // The sidebar comes first in the page, so Tab past it to reach the message box.
  for (let i = 0; i < 25; i++) {
    if ((await page.evaluate(() => document.activeElement?.tagName)) === "TEXTAREA") break;
    await page.keyboard.press("Tab");
  }
  await expect(page.getByRole("textbox", { name: "Your client's message" })).toBeFocused();
  await page.keyboard.type(SAMPLES[0].text);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Review", exact: true })).toBeVisible();

  // Tab until the tab list is reached (highlights and buttons come first).
  for (let i = 0; i < 30; i++) {
    if ((await page.evaluate(() => document.activeElement?.getAttribute("role"))) === "tab") break;
    await page.keyboard.press("Tab");
  }
  await expect(page.getByRole("tab", { name: "Review", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Brief & checklist", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Questions", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Questions for your client" })).toBeVisible();
});

test("Start again asks first, but only after something was edited", async ({ page }) => {
  await reviewBakery(page);

  // No edits: straight back, message kept.
  await page.getByRole("button", { name: "Start again", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Your client's message" })).toHaveValue(SAMPLES[1].text);

  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("tab", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await page.getByRole("button", { name: "Start again", exact: true }).click();
  await expect(page.getByText("Start again? Your edits will be lost.")).toBeVisible();

  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Questions", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start again", exact: true }).click();
  await page.getByRole("alert").getByRole("button", { name: "Start again", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Your client's message" })).toHaveValue(SAMPLES[1].text);
});

test("the quick check shows its banner and a Try again button", async ({ page }) => {
  await answerWith(page, { ...EXPECTED_VAGUE, mode: "quick", notice: "The AI was unavailable, so this is the quick check.", receipt: null });
  await page.goto("/app");
  await page.getByRole("button", { name: "Five vague words" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();

  await expect(page.getByText("The AI was unavailable, so this is the quick check.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Checked by code/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
});
