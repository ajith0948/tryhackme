import { expect, test } from "@playwright/test";
import { EXPECTED_BAKERY } from "../../src/contract/expected";

/**
 * A visitor with no account: the login page offers a guest visit (and the demo account when email login is on), and a
 * guest can review a message. /api/review is faked, so no AI is used. Needs no database and no MAIL_LOG.
 */
test("a guest can review a message without an account", async ({ page }) => {
  await page.route("**/api/review", (route) => route.fulfill({ json: EXPECTED_BAKERY }));

  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Just trying it out? No sign-up needed." })).toBeVisible();
  await page.getByRole("link", { name: "Continue as a guest" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("button", { name: "Bakery chat message" }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("list", { name: /^Summary:/ })).toBeVisible();
});
