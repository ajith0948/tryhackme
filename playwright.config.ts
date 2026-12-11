import { defineConfig, devices } from "@playwright/test";

const url = process.env.SITE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: url, permissions: ["clipboard-read", "clipboard-write"] },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // Testing the live link? Set SITE_URL and no local server is started.
  webServer: process.env.SITE_URL
    ? undefined
    : { command: "npm run dev", url, reuseExistingServer: true, timeout: 120_000 },
});
