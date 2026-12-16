import { readFileSync } from "node:fs";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { EXPECTED_BAKERY } from "../../src/contract/expected";
import { SAMPLES } from "../../src/contract/samples";

/**
 * Login, saved chats and the About page. See docs/ACCOUNTS.md. Every test fakes /api/review, so no AI is used.
 *
 * The tests that make a real account need a server with accounts switched on and WITHOUT Gmail: it then prints each
 * email in its terminal. Set MAIL_LOG to the file that holds that output. Without it they skip themselves, so no email
 * is ever sent to the made-up addresses used here.
 */
const MAIL_LOG = process.env.MAIL_LOG;

const BAKERY = SAMPLES[1].text;
const BAKERY_TITLE = "Need a website for my bakery Sweet…";
const BAKERY_SUMMARY = "Summary: 4 confirmed, 4 unclear, 6 missing";
const GYM = "Hello, we need a logo for our gym.";
const GYM_TITLE = "We need a logo for our gym.";
const REPLY = "Customers pay online by UPI and collect the order from the shop. We need it live by 1 November 2026.";

const PASSWORD = "first password 1";
const NEW_PASSWORD = "second password 2";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const overflowPx = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const pasteBox = (page: Page) => page.getByRole("textbox", { name: "Your client's message" });
const summary = (page: Page) => page.getByRole("list", { name: /^Summary:/ });
const menu = (page: Page) => page.getByRole("navigation", { name: "Main" });
const chatSelect = (page: Page) => page.getByRole("combobox", { name: "Chat", exact: true });
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const card = (page: Page) => page.getByRole("region", { name: "Your account" });
const submit = (page: Page) => card(page).locator('button[type="submit"]');
/** The line that says where the chats are: at the bottom of the sidebar, or under the Chat select on a phone. */
const note = (page: Page, words: string) => page.getByText(words, { exact: true }).filter({ visible: true }).first();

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

/** The result for the text that was sent: the bakery's, or the bakery's after a reply. */
async function fakeReview(page: Page) {
  const sent: string[] = [];
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    sent.push(text);
    await route.fulfill({ json: { ...EXPECTED_BAKERY, original: text } });
  });
  return sent;
}

async function reviewBakery(page: Page) {
  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(summary(page)).toHaveAccessibleName(BAKERY_SUMMARY);
}

/** Every address that was asked for under /api/chats, in order. */
function chatRequests(context: BrowserContext) {
  const seen: string[] = [];
  context.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/chats")) seen.push(`${request.method()} ${pathname}`);
  });
  return seen;
}

/** The account button: "Log in" for a guest, the person's name once logged in. */
async function openCard(page: Page) {
  await page
    .getByRole("button", { name: /^(Log in|Your account: .*)$/ })
    .filter({ visible: true })
    .last()
    .click();
  await expect(card(page)).toBeInViewport();
}

const toWorkspace = (page: Page) => menu(page).getByRole("button", { name: /^(Review a message|Workspace)$/ }).click();

// --- each test is its own visitor --------------------------------------------------------------------------------

const pick = () => Math.floor(Math.random() * 254) + 1;

/**
 * The server counts tries for each visitor's address, and all of these tests run on one computer. So each test says it
 * comes from an address of its own, the way a visitor behind a proxy does. The limits stay as they are. On Vercel this
 * header is ignored (src/accounts/auth.ts), so nobody can do this on the live site.
 */
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${pick()}.${pick()}.${pick()}` });
});

// --- real accounts -----------------------------------------------------------------------------------------------

/** The newest link in an email to this address with this subject. */
async function linkFromEmail(email: string, subject: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const log = readFileSync(MAIL_LOG!, "utf8").replace(/\r\n/g, "\n");
    const at = log.lastIndexOf(`[email] to: ${email}\n[email] subject: ${subject}\n`);
    expect(at, `an email to ${email}: ${subject}`).toBeGreaterThanOrEqual(0);
    link = /https?:\/\/\S+/.exec(log.slice(at))?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 10_000 });
  return link;
}

/** While the server is asked who is logged in, the card has no heading yet. */
const cardReady = (page: Page) => expect(card(page).getByRole("heading")).toBeVisible();

async function skipWithoutEmails(page: Page) {
  test.skip(!MAIL_LOG, "Set MAIL_LOG to the file with the server's output. See the top of this file.");
  await page.goto("/?page=about");
  await cardReady(page);
  const on = (await card(page).getByRole("button", { name: "Forgot password?" }).count()) > 0;
  test.skip(!on, "Login with email is not switched on here.");
}

const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

async function signUp(page: Page, email: string) {
  await card(page).getByRole("button", { name: "Sign up", exact: true }).first().click();
  await card(page).getByLabel("Name").fill("Asha Kumar");
  await card(page).getByLabel("Email").fill(email);
  await card(page).getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await submit(page).click();
  await expect(card(page).getByRole("heading", { name: "Check your email" })).toBeFocused();
  await expect(card(page)).toContainText(`Open the email we send to ${email} to finish.`);
}

/**
 * Opens the link in a tab of its own, as an email app does. The link only confirms the email: the tab has no login, and
 * the first tab asks for the password, with the email still filled in. Then the person logs in there.
 */
async function openVerificationLink(page: Page, email: string, password: string, { firstTabWaits = true } = {}) {
  const tab = await page.context().newPage();
  await tab.goto(await linkFromEmail(email, "Confirm your email for BriefReady"));
  await expect(tab.getByRole("heading", { name: "Your email is confirmed." })).toBeFocused();
  expect((await tab.request.get("/api/chats")).status(), "the link logs nobody in").toBe(401);
  await tab.close();

  // Only the "check your email" view hears the link. From the log in view, the card stays as it was.
  if (firstTabWaits) {
    await expect(card(page).getByRole("heading", { name: "Log in with your password." })).toBeVisible();
    await expect(
      card(page).getByText("An email was confirmed in another tab. If it was yours, log in with your password.", { exact: true }),
    ).toBeVisible();
    await expect(card(page).getByLabel("Email")).toHaveValue(email);
    await expect(card(page).getByRole("textbox", { name: "Password" })).toHaveValue("");
  }
  await logIn(page, email, password);
  await expect(card(page).getByRole("heading", { name: "Asha Kumar" })).toBeVisible();
  await expect(card(page)).toContainText(email);
}

async function logIn(page: Page, email: string, password: string) {
  await card(page).getByLabel("Email").fill(email);
  await card(page).getByRole("textbox", { name: "Password" }).fill(password);
  await submit(page).click();
}

async function logOut(page: Page) {
  await openCard(page);
  await card(page).getByRole("button", { name: "Log out", exact: true }).click();
  await expect(submit(page)).toHaveText("Log in");
  // Not even the hidden screen-reader line may keep the last chat's name.
  await expect(page.getByText("Need a website for my bakery")).toHaveCount(0);
}

test("an account keeps the chats: sign up as a guest with a chat, reload, go on, log out, log in", async ({ page, context }) => {
  await skipWithoutEmails(page);
  const requests = chatRequests(context);
  const sent = await fakeReview(page);
  const email = newEmail();

  // A guest reviews a message, then signs up. Nothing was sent to the account before that.
  await page.goto("/");
  await reviewBakery(page);
  await openCard(page);
  await signUp(page, email);
  expect(requests).toEqual([]);

  // The link is opened. The guest's chat is still here, and now it is saved.
  await openVerificationLink(page, email, PASSWORD);
  await card(page).getByRole("button", { name: "Go to my chats" }).click();
  await expect(summary(page)).toHaveAccessibleName(BAKERY_SUMMARY);
  await expect(note(page, "Saved to your account.")).toBeVisible();

  // Reload: the chat comes back from the account, with its result.
  await page.reload();
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(1);
  await openChat(page, BAKERY_TITLE);
  await expect(summary(page)).toHaveAccessibleName(BAKERY_SUMMARY);
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText("Sweet Crumbs");

  // Go on with the client's reply: both messages are sent, and the answer is saved too.
  await page.getByRole("button", { name: "Client replied? Add their reply", exact: true }).click();
  await page.getByRole("textbox", { name: "Client replied?" }).fill(REPLY);
  await page.getByRole("button", { name: "Update review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Client's reply", exact: true })).toBeVisible();
  expect(sent).toEqual([BAKERY, `${BAKERY}\n\n${REPLY}`]);

  // One more chat, and log out at once: the last words are saved first.
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  await logOut(page);

  // Nothing is left for the next person at this computer.
  await toWorkspace(page);
  await expect(pasteBox(page)).toHaveValue("");
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(0);
  await openCard(page);
  await expect(card(page).getByLabel("Email")).toHaveValue("");
  expect((await page.request.get("/api/chats")).status()).toBe(401);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  // A wrong password, then the right one: both chats are back, with the reply.
  await logIn(page, email, "not my password");
  await expect(card(page).getByRole("alert")).toHaveText("That email and password don't match.");
  await logIn(page, email, PASSWORD);
  await expect(card(page).getByRole("heading", { name: "Asha Kumar" })).toBeFocused();
  await toWorkspace(page);
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(1);
  await openChat(page, BAKERY_TITLE);
  if (isPhone(page)) await page.getByRole("button", { name: "Show the whole conversation" }).click();
  await expect(page.getByRole("region", { name: "Your client's message" })).toContainText(REPLY);
  await expect(page.getByRole("heading", { name: "Client's first message", exact: true })).toBeVisible();

  // A chat deleted here stays deleted.
  if (isPhone(page)) await page.getByRole("button", { name: "Delete this chat", exact: true }).click();
  else await page.getByRole("button", { name: `Delete chat: ${BAKERY_TITLE}`, exact: true }).click();
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
  await expect(note(page, "Saved to your account.")).toBeVisible();
  await page.reload();
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(1);
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
});

test("log in before opening the link, then forgot password and a new password", async ({ page }) => {
  await skipWithoutEmails(page);
  const email = newEmail();
  await signUp(page, email);

  // Not confirmed yet: said plainly, with a way to get the email again.
  await card(page).getByRole("button", { name: "Back to log in" }).click();
  await logIn(page, email, PASSWORD);
  await expect(card(page).getByRole("alert")).toHaveText("Open the link in your email first.");
  await expect(card(page).getByRole("button", { name: "Send it again" })).toBeVisible();
  await openVerificationLink(page, email, PASSWORD, { firstTabWaits: false });
  await logOut(page);

  // Forgot password. The answer is the same for an email without an account.
  await card(page).getByRole("button", { name: "Forgot password?" }).click();
  await expect(card(page).getByRole("heading", { name: "Forgot your password?" })).toBeFocused();
  await card(page).getByLabel("Email").fill(email);
  await submit(page).click();
  await expect(card(page)).toContainText(`If ${email} has an account, a link is on its way. It works for 30 minutes.`);

  const link = await linkFromEmail(email, "Set a new BriefReady password");
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  const first = page.getByRole("textbox", { name: "New password" });
  const again = page.getByRole("textbox", { name: "Type it again" });
  await first.fill(NEW_PASSWORD);
  await again.fill(`${NEW_PASSWORD}x`);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The two passwords don't match." })).toBeVisible();
  await again.fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Password changed. Log in with your new password." })).toBeFocused();

  // The old password is gone, the new one works, and the link works only once.
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await logIn(page, email, PASSWORD);
  await expect(card(page).getByRole("alert")).toHaveText("That email and password don't match.");
  await logIn(page, email, NEW_PASSWORD);
  await expect(card(page).getByRole("heading", { name: "Asha Kumar" })).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "This link has expired. Ask for a new one." })).toBeVisible();
});

test("delete account: needs the password, and takes the chats with it", async ({ page }) => {
  await skipWithoutEmails(page);
  const email = newEmail();
  await signUp(page, email);
  await openVerificationLink(page, email, PASSWORD);
  await toWorkspace(page);
  await pasteBox(page).fill(GYM);
  await expect(note(page, "Saving…")).toBeVisible();
  await expect(note(page, "Saved to your account.")).toBeVisible();

  await openCard(page);
  await card(page).getByRole("button", { name: "Delete account" }).click();
  await expect(card(page)).toContainText("This deletes your account and every saved chat. It can't be undone.");
  await card(page).getByRole("textbox", { name: "Password" }).fill("not my password");
  await submit(page).click();
  await expect(card(page).getByRole("alert")).toHaveText("That password doesn't match.");
  await card(page).getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await submit(page).click();

  await expect(submit(page)).toHaveText("Log in");
  await toWorkspace(page);
  await expect(chatEntry(page, GYM_TITLE)).toHaveCount(0);
  await openCard(page);
  await logIn(page, email, PASSWORD);
  await expect(card(page).getByRole("alert")).toHaveText("That email and password don't match.");
});

test("an expired email link says so, and its Log in link opens the login card, at both sizes", async ({ page }) => {
  await skipWithoutLogin(page);
  for (const viewport of [
    { width: 1366, height: 850 },
    { width: 390, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/auth/done?from=email&error=INVALID_TOKEN");
    await expect(page.getByRole("heading", { name: "This link doesn't work any more." })).toBeFocused();
    await expect(page.getByText("Log in with your email and password, and we'll offer to send a new one.", { exact: true })).toBeVisible();

    const link = page.getByRole("link", { name: "Log in", exact: true });
    expect((await link.boundingBox())!.height, "the link is at least 44 pixels tall").toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(card(page).getByLabel("Email")).toBeVisible();
    await expect(card(page).getByRole("textbox", { name: "Password" })).toBeVisible();
  }
});

// --- a pretend account: no email, no database ---------------------------------------------------------------------

/** Answers for /api/auth and /api/chats, so the screen can be tried against a server that misbehaves. */
async function pretendAccount(context: BrowserContext, start: { loggedIn: boolean }) {
  const server = { ...start, putStatus: 204, puts: 0, chatsStatus: 200 };
  const user = { id: "u1", name: "Ravi", email: "ravi@example.test", emailVerified: true };
  const session = { id: "s1", userId: "u1", token: "t", expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
  await context.route("**/api/auth/get-session*", (route) => route.fulfill({ json: server.loggedIn ? { user, session } : null }));
  await context.route("**/api/auth/list-accounts*", (route) => route.fulfill({ json: [{ id: "a1", providerId: "google", accountId: "1", userId: "u1", scopes: [] }] }));
  await context.route("**/api/chats", (route) => route.fulfill({ status: server.chatsStatus, json: { chats: [] } }));
  await context.route("**/api/chats/*", (route) => {
    if (route.request().method() === "PUT") server.puts++;
    return route.fulfill({ status: server.putStatus, body: "" });
  });
  return server;
}

async function skipWithoutLogin(page: Page) {
  await page.goto("/?page=about");
  await cardReady(page);
  test.skip((await card(page).getByText("Login is being set up").count()) > 0, "Login is not switched on here.");
}

test("the note tells the truth when saving fails, when the account is full, and when the login is gone", async ({ page, context }) => {
  await skipWithoutLogin(page);
  const server = await pretendAccount(context, { loggedIn: true });
  await page.goto("/");
  await expect(note(page, "Saved to your account.")).toBeVisible();

  server.putStatus = 500;
  await pasteBox(page).fill(GYM);
  await expect(note(page, "Not saved yet. Trying again.")).toBeVisible();
  await expect(pasteBox(page)).toHaveValue(GYM);
  server.putStatus = 204;
  await expect(note(page, "Saved to your account.")).toBeVisible({ timeout: 10_000 });

  server.putStatus = 409;
  await pasteBox(page).fill(`${GYM} And a poster.`);
  await expect(note(page, "Your account is full. Delete a chat to save new ones.")).toBeVisible();

  // Logged out on another device: the save is refused, the server says nobody is logged in, and the chats go.
  server.putStatus = 401;
  server.loggedIn = false;
  await pasteBox(page).fill(`${GYM} And a banner.`);
  await expect(toast(page)).toContainText("You were logged out");
  await expect(toast(page)).toContainText("Log in to see your chats again.");
  await expect(pasteBox(page)).toHaveValue("");
});

test("Google opens in a small window, and the guest's chat stays", async ({ page, context, baseURL }) => {
  await skipWithoutLogin(page);
  const google = card(page).getByRole("button", { name: "Continue with Google" });
  test.skip((await google.count()) === 0, "Google is not switched on here.");
  const server = await pretendAccount(context, { loggedIn: false });
  // Google itself is not asked: the window is sent straight to where Google would send it.
  let result = "/auth/done?window=small&error=access_denied";
  await context.route("**/api/auth/sign-in/social", (route) => {
    server.loggedIn = !result.includes("error");
    return route.fulfill({ json: { url: new URL(result, baseURL).href, redirect: false } });
  });

  await page.goto("/");
  await pasteBox(page).fill(GYM);
  await openCard(page);

  // It fails at Google, and the person closes the window: the buttons work again, with nothing to dismiss.
  let opened = page.waitForEvent("popup");
  await google.click();
  let small = await opened;
  await expect(small.getByRole("heading", { name: "That didn't work. Close this window and try again." })).toBeVisible();
  await small.close();
  await expect(google).toBeEnabled();
  await expect(card(page).getByRole("alert")).toHaveCount(0);

  // It works: the window closes itself, and the first tab is logged in with the chat still there.
  result = "/auth/done?window=small";
  opened = page.waitForEvent("popup");
  await google.click();
  small = await opened;
  if (!small.isClosed()) await small.waitForEvent("close");
  await expect(card(page).getByRole("heading", { name: "Ravi" })).toBeVisible();
  await card(page).getByRole("button", { name: "Delete account" }).click();
  // No password to type: this person only uses Google.
  await expect(card(page).getByRole("textbox")).toHaveCount(0);
  await card(page).getByRole("button", { name: "Keep my account" }).click();
  await card(page).getByRole("button", { name: "Go to my chats" }).click();
  await expect(pasteBox(page)).toHaveValue(GYM);
  await expect(note(page, "Saved to your account.")).toBeVisible();
  // Logged in, the privacy note must not promise that nothing is stored.
  await expect(page.getByText(/store nothing/)).toHaveCount(0);
  expect(server.puts).toBeGreaterThan(0);
});

// --- everyone else ------------------------------------------------------------------------------------------------

test("a guest never asks for saved chats", async ({ page, context }) => {
  const requests = chatRequests(context);
  await fakeReview(page);
  await page.goto("/");
  await reviewBakery(page);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await pasteBox(page).fill(GYM);
  // Longer than the wait before a save.
  await page.waitForTimeout(2_500);
  await page.reload();
  await expect(pasteBox(page)).toHaveValue("");
  await expect(chatEntry(page, BAKERY_TITLE)).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("the About page: the login card is left of the text on a laptop, and nothing scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize(isPhone(page) ? { width: 360, height: 780 } : { width: 1366, height: 850 });
  await page.goto("/");
  await menu(page).getByRole("button", { name: /^About/ }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText(/Better briefs\.\s*Better beginnings\./);
  await expect(card(page)).toBeVisible();
  const left = (await card(page).boundingBox())!;
  const text = (await title.boundingBox())!;
  if (isPhone(page)) {
    expect(left.y, "the card comes after the opening").toBeGreaterThan(text.y + text.height);
  } else {
    expect(left.x + left.width, "the card is left of the text").toBeLessThanOrEqual(text.x);
    expect(left.y, "the card is at the top").toBeLessThan(200);
  }
  expect(await overflowPx(page)).toBeLessThanOrEqual(0);

  // The system picture fits in its white box too.
  const picture = page.locator("#system-architecture");
  await picture.scrollIntoViewIfNeeded();
  const inside = await picture.evaluate((section) => {
    const right = section.getBoundingClientRect().right;
    return [...section.querySelectorAll("*")].every((part) => part.getBoundingClientRect().right <= right + 1);
  });
  expect(inside).toBe(true);
});

test("the About page: on a laptop the login card never slides over the system picture", async ({ page }) => {
  test.skip(isPhone(page), "On a phone the card is in one column, not beside the page.");
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await menu(page).getByRole("button", { name: /^About/ }).click();
  await expect(card(page)).toBeVisible();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let top = 0; top <= height; top += 100) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    const [cardBottom, pictureTop] = await page.evaluate(() => [
      document.getElementById("login-card")!.getBoundingClientRect().bottom,
      document.getElementById("system-architecture")!.getBoundingClientRect().top,
    ]);
    expect(cardBottom, `card bottom at scroll ${top}`).toBeLessThanOrEqual(pictureTop);
  }
});

test("/?page=about opens the About page, and the review page does not show first", async ({ page }) => {
  // Without the app's own code, the HTML is all there is: that is the first picture a visitor sees.
  await page.route("**/_next/static/**/*.js*", (route) => route.abort());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1")).toBeVisible();
  await page.goto("/?page=about", { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1")).toBeHidden();

  await page.unroute("**/_next/static/**/*.js*");
  await page.goto("/?page=about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Better briefs/);

  // Going to the review page clears the address, so a refresh stays there.
  await toWorkspace(page);
  await expect(pasteBox(page)).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await page.reload();
  await expect(pasteBox(page)).toBeVisible();
});

test("on a phone, a login error is in view, and the Log in link after an email opens the Email box in view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/?page=about#login-card");
  await card(page).getByLabel("Email").fill("nobody@example.test");
  await card(page).getByRole("textbox", { name: "Password" }).fill("not-the-password-1");
  await submit(page).click();
  // Below the edge of a small window, the error used to look like nothing had happened.
  await expect(card(page).getByRole("alert")).toBeInViewport();

  await page.goto("/auth/done?from=email");
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(card(page).getByLabel("Email")).toBeInViewport();
});

test("a Google or GitHub login that says why it failed shows the reason, not only 'Close this window'", async ({ page }) => {
  await page.goto("/auth/done?window=small&error=account_not_linked");
  await expect(
    page.getByRole("heading", { name: /This email already has an account here, made another way\. .*Close this window to go back\./ }),
  ).toBeVisible();
  // The small window has no app to go back to: no link there.
  await expect(page.getByRole("link", { name: /Go to BriefReady/ })).toHaveCount(0);
});
