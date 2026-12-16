import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  accountsReady,
  authUrl,
  emailCanBeSent,
  gmail,
  loginMethods,
  redisOn,
  trustedOrigins,
  turnstileKeys,
} from "../../../src/accounts/config";

const KEY = randomBytes(32).toString("base64");

const NAMES = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "CHATS_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
  "GMAIL_USER",
  "GMAIL_APP_PASSWORD",
  "G_MAIL_ID",
  "APP_PASSWORD",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "VERCEL",
  "VERCEL_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
];

/** Every key blank, then the ones a test needs. */
function keys(set: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  for (const name of NAMES) vi.stubEnv(name, "");
  vi.stubEnv("NODE_ENV", "test");
  for (const [name, value] of Object.entries(set)) vi.stubEnv(name, value);
}
const ready = { DATABASE_URL: "postgres://x", BETTER_AUTH_SECRET: "s".repeat(32), CHATS_KEY: KEY };

afterEach(() => vi.unstubAllEnvs());

describe("accountsReady", () => {
  test("needs the database, the secret and a CHATS_KEY of exactly 32 bytes", () => {
    keys();
    expect(accountsReady()).toBe(false);
    keys(ready);
    expect(accountsReady()).toBe(true);
    for (const missing of Object.keys(ready)) {
      keys({ ...ready, [missing]: "" });
      expect(accountsReady(), missing).toBe(false);
    }
  });

  test("a blank or spaces-only value is missing", () => {
    keys({ ...ready, DATABASE_URL: "   " });
    expect(accountsReady()).toBe(false);
  });

  test("CHATS_KEY of 31 or 33 bytes is not valid", () => {
    keys({ ...ready, CHATS_KEY: randomBytes(31).toString("base64") });
    expect(accountsReady()).toBe(false);
    keys({ ...ready, CHATS_KEY: randomBytes(33).toString("base64") });
    expect(accountsReady()).toBe(false);
    keys({ ...ready, CHATS_KEY: "not a key" });
    expect(accountsReady()).toBe(false);
  });

  test("is read each time, not once", () => {
    keys(ready);
    expect(accountsReady()).toBe(true);
    vi.stubEnv("DATABASE_URL", "");
    expect(accountsReady()).toBe(false);
  });
});

describe("loginMethods", () => {
  test("all off with no keys", () => {
    keys();
    expect(loginMethods()).toEqual({ email: false, google: false, github: false, turnstileSiteKey: null });
  });

  test("all off when the other keys are set but the site is not ready", () => {
    keys({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", GMAIL_USER: "a@b.c", GMAIL_APP_PASSWORD: "x" });
    expect(loginMethods()).toEqual({ email: false, google: false, github: false, turnstileSiteKey: null });
  });

  test("email needs Gmail, except on a laptop (development), never in production", () => {
    keys(ready);
    expect(loginMethods().email).toBe(false);
    keys({ ...ready, NODE_ENV: "development" });
    expect(loginMethods().email).toBe(true);
    keys({ ...ready, NODE_ENV: "production" });
    expect(loginMethods().email).toBe(false);
    keys({ ...ready, NODE_ENV: "production", GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" });
    expect(loginMethods().email).toBe(true);
    expect(emailCanBeSent()).toBe(true);
  });

  test("Google and GitHub each need both of their keys", () => {
    keys({ ...ready, GOOGLE_CLIENT_ID: "a" });
    expect(loginMethods().google).toBe(false);
    keys({ ...ready, GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" });
    expect(loginMethods()).toMatchObject({ google: true, github: false });
    keys({ ...ready, GITHUB_CLIENT_ID: "a", GITHUB_CLIENT_SECRET: "b" });
    expect(loginMethods()).toMatchObject({ google: false, github: true });
  });
});

describe("Gmail", () => {
  test("the spaces of an app password are removed", () => {
    keys({ GMAIL_USER: " me@gmail.com ", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop" });
    expect(gmail()).toEqual({ user: "me@gmail.com", password: "abcdefghijklmnop" });
  });

  test("needs both", () => {
    keys({ GMAIL_USER: "me@gmail.com" });
    expect(gmail()).toBeNull();
    keys({ G_MAIL_ID: "me@gmail.com" });
    expect(gmail()).toBeNull();
  });

  test("the team's own names work too, and ours come first", () => {
    keys({ G_MAIL_ID: "team@gmail.com", APP_PASSWORD: "abcd efgh" });
    expect(gmail()).toEqual({ user: "team@gmail.com", password: "abcdefgh" });
    keys({ G_MAIL_ID: "team@gmail.com", APP_PASSWORD: "abcd efgh", GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "x" });
    expect(gmail()).toEqual({ user: "me@gmail.com", password: "x" });
  });
});

describe("Redis", () => {
  test("off without keys, on with either name", () => {
    keys();
    expect(redisOn()).toBe(false);
    keys({ UPSTASH_REDIS_REST_URL: "https://a", UPSTASH_REDIS_REST_TOKEN: "t" });
    expect(redisOn()).toBe(true);
    keys({ KV_REST_API_URL: "https://a", KV_REST_API_TOKEN: "t" });
    expect(redisOn()).toBe(true);
  });

  test("a url without a token is off", () => {
    keys({ UPSTASH_REDIS_REST_URL: "https://a" });
    expect(redisOn()).toBe(false);
  });

  test("a blank Upstash name falls back to the Vercel name", () => {
    keys({ UPSTASH_REDIS_REST_URL: "  ", UPSTASH_REDIS_REST_TOKEN: "t", KV_REST_API_URL: "https://a" });
    expect(redisOn()).toBe(true);
  });
});

describe("addresses", () => {
  test("authUrl defaults to the laptop and drops a trailing slash", () => {
    keys();
    expect(authUrl()).toBe("http://localhost:3000");
    keys({ BETTER_AUTH_URL: "https://briefready.app/" });
    expect(authUrl()).toBe("https://briefready.app");
  });

  test("on a laptop both localhost and 127.0.0.1 are trusted; a live site trusts only itself", () => {
    keys({ BETTER_AUTH_URL: "http://localhost:3000" });
    expect(trustedOrigins().sort()).toEqual(["http://127.0.0.1:3000", "http://localhost:3000"]);
    keys({ BETTER_AUTH_URL: "https://briefready.app" });
    expect(trustedOrigins()).toEqual(["https://briefready.app"]);
  });
});

describe("Turnstile", () => {
  const turnstile = { TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret" };
  const email = { ...ready, NODE_ENV: "development" };

  test("needs both keys", () => {
    keys(email);
    expect(turnstileKeys()).toBeNull();
    keys({ ...email, TURNSTILE_SITE_KEY: "site" });
    expect(turnstileKeys()).toBeNull();
    keys({ ...email, ...turnstile });
    expect(turnstileKeys()).toEqual({ siteKey: "site", secretKey: "secret" });
  });

  test("the site key is shared only when email login is on", () => {
    keys({ ...email, ...turnstile });
    expect(loginMethods().turnstileSiteKey).toBe("site");
    keys({ ...email, TURNSTILE_SITE_KEY: "site" });
    expect(loginMethods().turnstileSiteKey).toBeNull();
    keys({ ...ready, NODE_ENV: "production", ...turnstile });
    expect(loginMethods().turnstileSiteKey).toBeNull();
  });
});
