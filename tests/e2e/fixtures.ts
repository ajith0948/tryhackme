import { readFileSync } from "node:fs";
import { expect, test as base, type Page } from "@playwright/test";

/**
 * Everything except the account test runs logged in. One real account is made through the API for each worker (a
 * code from the server's printed emails confirms it), and its cookies are reused by every test. /api/chats is faked
 * in each test, so nothing is saved, and /api/review is faked by the test itself.
 *
 * Needs a server with accounts switched on and WITHOUT Gmail, and MAIL_LOG set to the file with the server's output.
 * See docs/ACCOUNTS.md. Without MAIL_LOG every test that uses this file skips itself.
 */
export const MAIL_LOG = process.env.MAIL_LOG;
const SITE = process.env.SITE_URL ?? "http://localhost:3000";

const pick = () => Math.floor(Math.random() * 254) + 1;

type StorageState = Awaited<ReturnType<import("@playwright/test").BrowserContext["storageState"]>>;

export const test = base.extend<{ chatsFaked: void }, { account: { state: StorageState; ip: string } }>({
  account: [
    async ({ playwright }, run, workerInfo) => {
      test.skip(!MAIL_LOG, "Set MAIL_LOG to the file with the server's output. See the top of tests/e2e/fixtures.ts.");
      // The server counts tries for each address, and every test runs on one computer: each worker comes from its own.
      const ip = `10.${pick()}.${pick()}.${pick()}`;
      const email = `e2e-w${workerInfo.workerIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
      const password = "worker password 1";
      const api = await playwright.request.newContext({
        baseURL: SITE,
        extraHTTPHeaders: { origin: SITE, "x-forwarded-for": ip },
      });
      const signUp = await api.post("/api/auth/sign-up/email", { data: { name: "Asha Kumar", email, password } });
      expect(signUp.ok(), "sign up").toBe(true);

      let otp = "";
      await expect(async () => {
        const log = readFileSync(MAIL_LOG!, "utf8").replace(/\r\n/g, "\n");
        const at = log.lastIndexOf(`[email] to: ${email}\n[email] subject: `);
        expect(at, `an email to ${email}`).toBeGreaterThanOrEqual(0);
        otp = /subject: (\d{6}) is your BriefReady code/.exec(log.slice(at))?.[1] ?? "";
        expect(otp).not.toBe("");
      }).toPass({ timeout: 10_000 });

      const verify = await api.post("/api/auth/email-otp/verify-email", { data: { email, otp, password } });
      expect(verify.ok(), "confirm the email").toBe(true);
      const state = await api.storageState();
      await api.dispose();
      await run({ state, ip });

      // The account is not needed any more.
      const after = await playwright.request.newContext({
        baseURL: SITE,
        storageState: state,
        extraHTTPHeaders: { origin: SITE, "x-forwarded-for": ip },
      });
      await after.post("/api/auth/delete-user", { data: { password } });
      await after.dispose();
    },
    { scope: "worker" },
  ],

  storageState: async ({ account }, run) => run(account.state),
  extraHTTPHeaders: async ({ account }, run) => run({ "x-forwarded-for": account.ip }),

  // Every page of every test starts with no saved chats, and saves go nowhere.
  chatsFaked: [
    async ({ context }, run) => {
      await context.route(
        (url) => url.pathname.startsWith("/api/chats"),
        (route) =>
          route.request().method() === "GET" ? route.fulfill({ json: { chats: [] } }) : route.fulfill({ status: 204 }),
      );
      await run();
    },
    { auto: true },
  ],
});

export { expect };
export type { Locator, Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

/**
 * On a phone the chats and the profile are in a drawer. Opens it (a laptop shows them all the time). A press that comes
 * before the page is ready does nothing, so it is pressed again until the drawer is there.
 */
export async function openSidebar(page: Page) {
  if (!isPhone(page)) return;
  const drawer = page.getByRole("dialog", { name: "Your chats" });
  await expect(async () => {
    if (!(await drawer.isVisible())) await page.getByRole("button", { name: "Open your chats" }).click({ timeout: 2000 });
    await expect(drawer).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}
