import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { EXPECTED_BAKERY } from "../../src/contract/expected";
import { openSidebar } from "./fixtures";

/**
 * The whole way for one person: sign up with a code, use the app, log out, forgot password, delete the account.
 * See docs/ACCOUNTS.md. /api/review is faked, so no AI is used.
 *
 * It needs a server with accounts switched on and WITHOUT Gmail: the server then prints each email in its terminal.
 * Set MAIL_LOG to the file that holds that output. Without it the test skips itself, so no email is ever sent to the
 * made-up address used here.
 */
const MAIL_LOG = process.env.MAIL_LOG;

const PASSWORD = "first password 1";
const NEW_PASSWORD = "second password 2";
const REPLY = "Customers pay online by UPI and collect the order from the shop. We need it live by 1 November 2026.";

const pick = () => Math.floor(Math.random() * 254) + 1;

/** The newest 6-digit code mailed to this address whose subject ends with these words. */
async function codeFor(email: string, kind: "code" | "password code"): Promise<string> {
  let code = "";
  await expect(async () => {
    const log = readFileSync(MAIL_LOG!, "utf8").replace(/\r\n/g, "\n");
    const at = log.lastIndexOf(`[email] to: ${email}\n[email] subject: `);
    expect(at, `an email to ${email}`).toBeGreaterThanOrEqual(0);
    const subject = /subject: (\d{6}) is your BriefReady (code|password code)/.exec(log.slice(at));
    expect(subject?.[2]).toBe(kind);
    code = subject![1];
  }).toPass({ timeout: 10_000 });
  return code;
}

const card = (page: Page) => page.getByRole("region", { name: "Your account" });
const submit = (page: Page) => card(page).locator('button[type="submit"]');
const codeBox = (page: Page) => card(page).getByLabel("6-digit code");

async function openProfile(page: Page) {
  await page.getByRole("button", { name: /^Your account: / }).filter({ visible: true }).click();
}

test("the whole way: sign up, code, app, log out, forgot password, delete account", async ({ page, context }) => {
  test.skip(!MAIL_LOG, "Set MAIL_LOG to the file with the server's output. See the top of this file.");
  // The server counts tries for each address. This test says it comes from an address of its own.
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${pick()}.${pick()}.${pick()}` });
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  const sent: string[] = [];
  await page.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON() as { text: string };
    sent.push(text);
    await route.fulfill({ json: { ...EXPECTED_BAKERY, original: text } });
  });

  // A visitor can use the app as a guest, and sees the landing page at /.
  await page.goto("/app");
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Sign up", exact: true }).first().click();
  await expect(page).toHaveURL(/\/signup$/);

  // Sign up. A wrong code is refused, the right one logs in.
  await card(page).getByLabel("Username").fill("Asha Kumar");
  await card(page).getByLabel("Email").fill(email);
  await card(page).getByRole("textbox", { name: "Password", exact: true }).fill(PASSWORD);
  await submit(page).click();
  await expect(card(page).getByRole("heading", { name: "Check your email" })).toBeVisible();
  const code = await codeFor(email, "code");
  await codeBox(page).fill(code === "000000" ? "111111" : "000000");
  await submit(page).click();
  await expect(card(page).getByText("That code isn't right.")).toBeVisible();
  await codeBox(page).fill(code);
  await submit(page).click();
  // Logged in: the home page, whose button opens the app.
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "Open the app" }).first().click();
  await expect(page).toHaveURL(/\/app$/);

  // The app: a sample, a review, then the client's reply.
  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("list", { name: /^Summary:/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Client replied?" }).fill(REPLY);
  await page.getByRole("button", { name: "Update review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Client's reply", exact: true })).toBeVisible();
  expect(sent).toHaveLength(2);

  // The chat is saved to the account: wait until the server has it, then reload.
  await expect
    .poll(async () => (await page.request.get("/api/chats")).text(), { timeout: 15_000 })
    .toContain("UPI");
  await page.reload();
  await openSidebar(page);
  await expect(page.getByRole("navigation", { name: /^chats$/i }).filter({ visible: true }).first()).toContainText("bakery");

  // Log out goes to the landing page, and the app is closed again.
  await openProfile(page);
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login");

  // Forgot password: an unknown email is told so, the real one gets a code and a new password.
  await card(page).getByRole("button", { name: "Forgot password?" }).click();
  await card(page).getByLabel("Email").fill(`nobody-${email}`);
  await submit(page).click();
  await expect(card(page).getByText("This email isn't registered. Please sign up first.")).toBeVisible();
  await card(page).getByLabel("Email").fill(email);
  await submit(page).click();
  await expect(card(page).getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await codeBox(page).fill(await codeFor(email, "password code"));
  await card(page).getByRole("textbox", { name: "New password", exact: true }).fill(NEW_PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "Open the app" }).first().click();
  await expect(page).toHaveURL(/\/app$/);

  // Delete the account: back to the landing page, and the login no longer works.
  await openSidebar(page);
  await openProfile(page);
  await page.getByRole("menuitem", { name: "Delete account" }).click();
  await page.getByRole("alertdialog").getByLabel("Password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login");
  await card(page).getByLabel("Email").fill(email);
  await card(page).getByRole("textbox", { name: "Password", exact: true }).fill(NEW_PASSWORD);
  await submit(page).click();
  await expect(card(page).getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
