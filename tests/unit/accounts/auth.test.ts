import { createHmac, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { buildOptions, CODE_LIMITS, EMAIL_LIMITS, emailHook, ENDS, forgetUnconfirmed, getSessionUser } from "../../../src/accounts/auth";
import { hashPassword } from "../../../src/accounts/password";

// Nothing is really sent: the emails are written down instead.
const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("../../../src/accounts/email", async (original) => ({
  ...(await original<typeof import("../../../src/accounts/email")>()),
  sendEmail: async (mail: { to: string; subject: string; text: string }) => {
    sent.push({ to: mail.to, subject: mail.subject, text: mail.text });
  },
}));
import { resetLimiter } from "../../../src/accounts/limiter";
import { CODE_LENGTH, MAX_PASSWORD, MIN_PASSWORD } from "../../../src/lib/account-types";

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
];
function env(set: Record<string, string> = {}) {
  vi.unstubAllEnvs();
  for (const name of NAMES) vi.stubEnv(name, "");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BETTER_AUTH_SECRET", "t".repeat(32));
  for (const [name, value] of Object.entries(set)) vi.stubEnv(name, value);
}

const fakePool = {} as Pool;
/** Pretends to be Better Auth's database layer. Only the one call that forgets an unconfirmed account is watched. */
function rows() {
  return { deleteMany: vi.fn(async () => 1) };
}
const ONE_DELETE = {
  model: "user",
  where: [
    { field: "email", value: "ada@example.com" },
    { field: "emailVerified", value: false },
  ],
};
const SIGN_UP = { name: "Ada", password: "a long enough password" };
const GMAIL = { GMAIL_USER: "me@example.com", GMAIL_APP_PASSWORD: "app password" };

beforeEach(() => {
  env();
  resetLimiter();
  sent.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("the settings of Better Auth", () => {
  test("the rules of docs/ACCOUNTS.md", () => {
    env({ GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "x" });
    const o = buildOptions(fakePool);
    expect(o.basePath).toBe("/api/auth");
    expect(o.telemetry.enabled).toBe(false);
    expect(o.emailAndPassword).toMatchObject({
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
    });
    expect(o.emailVerification).toMatchObject({ sendOnSignUp: true, sendOnSignIn: true, autoSignInAfterVerification: true });
    expect(o.session).toMatchObject({ expiresIn: 2_592_000, updateAge: 86_400 });
    expect(o.session.cookieCache).toEqual({ enabled: true, maxAge: 300, strategy: "jwt" });
    expect(o.user.deleteUser.enabled).toBe(true);
    expect(o.advanced.defaultCookieAttributes).toEqual({ httpOnly: true, sameSite: "lax" });
  });

  test("the robot check is a plugin only when both Turnstile keys are set", () => {
    expect(buildOptions(fakePool).plugins.map((p) => p.id)).toEqual(["email-otp"]);
    env({ TURNSTILE_SITE_KEY: "site" });
    expect(buildOptions(fakePool).plugins).toHaveLength(1);
    env({ TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret" });
    const plugin = buildOptions(fakePool).plugins[1];
    expect(plugin.id).toBe("captcha");
    expect(plugin.options).toMatchObject({
      provider: "cloudflare-turnstile",
      secretKey: "secret",
      endpoints: ["/sign-up/email", "/email-otp/request-password-reset"],
    });
  });

  test("the code plugin: 6 digits, 10 minutes, 5 tries, stored hashed, no sign-up by code", () => {
    const plugin = buildOptions(fakePool).plugins[0];
    expect(plugin.id).toBe("email-otp");
    expect(plugin.options).toMatchObject({
      otpLength: CODE_LENGTH,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "hashed",
      disableSignUp: true,
      overrideDefaultEmailVerification: true,
    });
    expect(CODE_LENGTH).toBe(6);
  });

  test("email sign-up is on only when an email can be sent (Gmail, or a laptop)", () => {
    expect(buildOptions(fakePool).emailAndPassword.enabled).toBe(false);
    env({ NODE_ENV: "production" });
    expect(buildOptions(fakePool).emailAndPassword.enabled).toBe(false);
    env({ NODE_ENV: "production", GMAIL_USER: "me@gmail.com", GMAIL_APP_PASSWORD: "x" });
    expect(buildOptions(fakePool).emailAndPassword.enabled).toBe(true);
    env({ NODE_ENV: "development" });
    expect(buildOptions(fakePool).emailAndPassword.enabled).toBe(true);
  });

  test("stored codes are hashed, so someone who can only read the database cannot use them", () => {
    expect(buildOptions(fakePool).verification.storeIdentifier).toBe("hashed");
  });

  test("the routes the app never uses are switched off, the link ones and the code ones we do not need", () => {
    const { disabledPaths } = buildOptions(fakePool);
    for (const path of [
      "/update-user",
      "/change-password",
      "/list-sessions",
      "/revoke-sessions",
      "/link-social",
      "/delete-user/callback",
      "/request-password-reset",
      "/reset-password",
      "/verify-email",
      "/send-verification-email",
      "/sign-in/email-otp",
      "/email-otp/check-verification-otp",
      "/forget-password/email-otp",
      "/email-otp/request-email-change",
      "/email-otp/change-email",
    ]) {
      expect(disabledPaths).toContain(path);
    }
    // What the app does use.
    for (const path of [
      "/list-accounts",
      "/get-session",
      "/sign-out",
      "/delete-user",
      "/email-otp/send-verification-otp",
      "/email-otp/verify-email",
      "/email-otp/request-password-reset",
      "/email-otp/reset-password",
    ]) {
      expect(disabledPaths).not.toContain(path);
    }
  });

  test("the log keeps the message and drops the details (a database error can hold an email)", () => {
    const { logger } = buildOptions(fakePool);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    logger.log("error", "Failed to create user", { detail: "Key (email)=(a@b.co) already exists." });
    logger.log("warn", "Careful", "a@b.co");
    expect(error.mock.calls).toEqual([["[auth] Failed to create user"]]);
    expect(warn.mock.calls).toEqual([["[auth] Careful"]]);
    warn.mockRestore();
    error.mockRestore();
  });

  test("a provider that does not confirm the email cannot make a new account", async () => {
    const { validateUserInfo } = buildOptions(fakePool).user;
    const oauth = { method: "oauth", action: "create-user" };
    expect(await validateUserInfo({ user: { emailVerified: false }, source: oauth })).toEqual({ error: "email_not_verified" });
    expect(await validateUserInfo({ user: {}, source: oauth })).toEqual({ error: "email_not_verified" });
    expect(await validateUserInfo({ user: { emailVerified: true }, source: oauth })).toBeUndefined();
    // Sign-up by email is confirmed by the code, later.
    expect(await validateUserInfo({ user: { emailVerified: false }, source: { method: "email", action: "create-user" } })).toBeUndefined();
  });

  test("a Google login that is proven to own the email replaces an unconfirmed account, nothing else", async () => {
    env({ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s" });
    const { google } = buildOptions(fakePool).socialProviders as { google: { mapProfileToUser(profile: object): Promise<object> } };
    // Without a database nothing is looked up: only a profile that says the email is confirmed gets that far.
    await expect(google.mapProfileToUser({ email: "a@b.co", email_verified: false })).resolves.toEqual({});
    await expect(google.mapProfileToUser({ email_verified: true })).resolves.toEqual({});
  });

  test("passwords use our own Argon2id functions", () => {
    const { password } = buildOptions(fakePool).emailAndPassword;
    expect(typeof password.hash).toBe("function");
    expect(typeof password.verify).toBe("function");
  });

  test("a Google login never joins an account that was made another way", () => {
    const { accountLinking } = buildOptions(fakePool).account;
    expect(accountLinking.requireLocalEmailVerified).toBe(true);
    // Google or GitHub never joins an account that was made another way: a stranger's password would still open it.
    expect(accountLinking.disableImplicitLinking).toBe(true);
    expect(accountLinking).not.toHaveProperty("trustedProviders");
  });

  test("rate limits are on in development too, with the numbers of the plan", () => {
    env({ NODE_ENV: "development" });
    const { rateLimit } = buildOptions(fakePool);
    expect(rateLimit.enabled).toBe(true);
    expect(rateLimit.customRules["/sign-in/email"]).toEqual({ window: 60, max: 10 });
    expect(rateLimit.customRules["/sign-up/email"]).toEqual({ window: 600, max: 10 });
    expect(rateLimit.customRules["/email-otp/send-verification-otp"]).toEqual({ window: 600, max: 5 });
    expect(rateLimit.customRules["/email-otp/verify-email"]).toEqual({ window: 600, max: 20 });
    expect(rateLimit.customRules["/email-otp/request-password-reset"]).toEqual({ window: 600, max: 10 });
    expect(rateLimit.customRules["/email-otp/reset-password"]).toEqual({ window: 600, max: 20 });
    expect({ window: rateLimit.window, max: rateLimit.max }).toEqual({ window: 60, max: 100 });
    expect(EMAIL_LIMITS).toEqual({
      login: { max: 10, windowSeconds: 900 },
      loginAnywhere: { max: 100, windowSeconds: 900 },
    });
    expect(CODE_LIMITS).toEqual({
      here: { max: 5, windowSeconds: 1800 },
      anywhere: { max: 15, windowSeconds: 1800 },
    });
  });

  test("Better Auth's counts go through our limiter, and the address is not kept as it is", async () => {
    const { consume } = buildOptions(fakePool).rateLimit.customStorage;
    const rule = { window: 60, max: 2 };
    expect(await consume("203.0.113.5|/sign-in/email", rule)).toEqual({ allowed: true, retryAfter: null });
    await consume("203.0.113.5|/sign-in/email", rule);
    const refused = await consume("203.0.113.5|/sign-in/email", rule);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBeGreaterThan(0);
  });

  test("made-up paths share one count, so they are limited and cannot fill the memory", async () => {
    const { consume } = buildOptions(fakePool).rateLimit.customStorage;
    const rule = { window: 60, max: 100 };
    const answers = [];
    for (let i = 0; i < 150; i++) answers.push(await consume(`203.0.113.9|/r${i}`, rule));
    expect(answers.filter((answer) => answer.allowed)).toHaveLength(100);
    expect(answers.filter((answer) => !answer.allowed)).toHaveLength(50);
    // The address is the part before the first "|": a path that holds one is still a made-up path.
    expect((await consume("203.0.113.9|/a|/sign-in/email", rule)).allowed).toBe(false);
    // Another visitor is not affected, and a path with a rule of its own keeps its own count.
    expect((await consume("203.0.113.10|/r1", rule)).allowed).toBe(true);
    expect((await consume("203.0.113.9|/sign-in/email", { window: 60, max: 10 })).allowed).toBe(true);
  });

  test("made-up paths cannot restart their count by taking a path with a short window", async () => {
    const { consume } = buildOptions(fakePool).rateLimit.customStorage;
    // Better Auth gives a made-up path under /sign-in a window of 10 seconds. The rule of "everything else" is used.
    const short = { window: 10, max: 3 };
    const answers = [];
    for (let i = 0; i < 110; i++) answers.push(await consume(`203.0.113.20|/sign-in/zzz${i}`, short));
    expect(answers.filter((answer) => answer.allowed)).toHaveLength(100);
    // The count is the one for a minute, not the 10 seconds of the rule that was handed in.
    const refused = answers[109];
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBeGreaterThan(10);
  });

  test("Google and GitHub are added only with both keys", () => {
    expect(buildOptions(fakePool).socialProviders).toEqual({});
    env({ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s", GITHUB_CLIENT_ID: "h" });
    expect(Object.keys(buildOptions(fakePool).socialProviders)).toEqual(["google"]);
  });

  test("on Vercel the address comes from x-vercel-forwarded-for only", () => {
    expect(buildOptions(fakePool).advanced.ipAddress).toEqual({});
    env({ VERCEL: "1" });
    expect(buildOptions(fakePool).advanced.ipAddress).toEqual({ ipAddressHeaders: ["x-vercel-forwarded-for"] });
  });

  test("cookies are Secure in production only", () => {
    expect(buildOptions(fakePool).advanced.useSecureCookies).toBe(false);
    env({ NODE_ENV: "production" });
    expect(buildOptions(fakePool).advanced.useSecureCookies).toBe(true);
  });

  test("emails are sent after the answer; outside a request the task simply runs", async () => {
    const run = vi.fn();
    const task = Promise.resolve().then(run);
    expect(() => buildOptions(fakePool).advanced.backgroundTasks.handler(task)).not.toThrow();
    await task;
    expect(run).toHaveBeenCalledTimes(1);
    // A failing task must not become an unhandled rejection.
    expect(() => buildOptions(fakePool).advanced.backgroundTasks.handler(Promise.reject(new Error("x")))).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

  test("no OAuth token is written to the database", async () => {
    const { create, update } = buildOptions(fakePool).databaseHooks.account;
    const tokens = { accessToken: "a", refreshToken: "r", idToken: "i", accessTokenExpiresAt: new Date(), password: "hash", providerId: "google" };
    const made = await create.before(tokens);
    expect(made.data).toEqual({ accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null });
    expect(made.data).not.toHaveProperty("password");
    expect((await update.before({ password: "new hash" })).data).toEqual({});
  });
});

describe("the per-email hook", () => {
  type FakeUser = { id: string; emailVerified: boolean; name?: string };
  /** The users of the pretend database, by email. */
  let users: Record<string, FakeUser>;
  /** The password hash of each user. */
  let hashes: Record<string, string>;
  const internalAdapter = {
    findUserByEmail: vi.fn(async (email: string) => (users[email] ? { user: { ...users[email], email } } : null)),
    findAccounts: vi.fn(async (id: string) => [{ providerId: "credential", password: hashes[id] }]),
  };
  beforeEach(() => {
    users = {};
    hashes = {};
  });

  /** Runs the hook the way Better Auth does. */
  async function run(path: string, body: unknown, extra: Record<string, unknown> = {}) {
    const context = { options: {}, adapter: rows(), internalAdapter, ...(extra.context as object) };
    return (emailHook as unknown as (ctx: unknown) => Promise<unknown>)({
      path,
      body,
      json: (value: unknown) => value,
      ...extra,
      context,
    });
  }
  const from = (address: string) => new Request("http://localhost:3000/api/auth/sign-in/email", { headers: { "x-forwarded-for": address } });

  test("the email is trimmed and lower-cased before Better Auth sees it", async () => {
    users["ada@example.com"] = { id: "u1", emailVerified: false };
    hashes.u1 = await hashPassword("x");
    const paths = ["/sign-in/email", "/sign-up/email", "/email-otp/send-verification-otp", "/email-otp/verify-email", "/email-otp/request-password-reset", "/email-otp/reset-password"];
    for (const path of paths) {
      const body = { email: "  Ada@Example.COM ", password: "x", type: "email-verification" };
      const result = (await run(path, body)) as { context: { body: { email: string; password: string } } };
      if (path === "/email-otp/send-verification-otp") expect(result.context.body.email).toBe("ada@example.com");
      else expect(result.context.body).toMatchObject({ email: "ada@example.com", password: "x" });
    }
  });

  test("other paths and other bodies are left alone", async () => {
    expect(await run("/get-session", { email: "A@b.c" })).toBeUndefined();
    expect(await run("/sign-in/email", { email: 5 })).toBeUndefined();
    expect(await run("/sign-in/email", undefined)).toBeUndefined();
  });

  test("log in: the 11th try for one email from one address in 15 minutes is refused with 429, whatever the case or spaces", async () => {
    for (let i = 0; i < 10; i++) {
      const email = i % 2 ? "Ada@Example.com" : " ada@example.com ";
      expect(await run("/sign-in/email", { email, password: "x" }, { request: from("198.51.100.7") })).toHaveProperty("context");
    }
    await expect(run("/sign-in/email", { email: "ADA@example.com", password: "x" }, { request: from("198.51.100.7") })).rejects.toMatchObject({
      statusCode: 429,
      body: { message: "Too many requests. Please try again later." },
    });
    // Someone else is not affected.
    expect(await run("/sign-in/email", { email: "bob@example.com", password: "x" }, { request: from("198.51.100.7") })).toHaveProperty("context");
  });

  test("log in: a stranger who used up the tries cannot lock the owner out from another address", async () => {
    for (let i = 0; i < 10; i++) await run("/sign-in/email", { email: "ada@example.com", password: "wrong" }, { request: from("198.51.100.7") });
    await expect(run("/sign-in/email", { email: "ada@example.com", password: "wrong" }, { request: from("198.51.100.7") })).rejects.toMatchObject({ statusCode: 429 });
    // The owner, from home, with the right password.
    expect(await run("/sign-in/email", { email: "ada@example.com", password: "right" }, { request: from("203.0.113.44") })).toHaveProperty("context");
  });

  test("log in: from everywhere together, one email is still limited (100 in 15 minutes)", async () => {
    for (let i = 0; i < 100; i++) {
      await run("/sign-in/email", { email: "ada@example.com", password: "x" }, { request: from(`198.51.100.${i + 1}`) });
    }
    await expect(run("/sign-in/email", { email: "ada@example.com", password: "x" }, { request: from("203.0.113.1") })).rejects.toMatchObject({ statusCode: 429 });
  });

  test("log in with no address at all (a script) is counted under one name", async () => {
    for (let i = 0; i < 10; i++) await run("/sign-in/email", { email: "ada@example.com", password: "x" });
    await expect(run("/sign-in/email", { email: "ada@example.com", password: "x" })).rejects.toMatchObject({ statusCode: 429 });
  });

  test("forgot password: an email nobody signed up with is said so, and a known one goes on", async () => {
    await expect(run("/email-otp/request-password-reset", { email: "nobody@example.com" })).rejects.toMatchObject({
      statusCode: 400,
      body: { code: "EMAIL_NOT_REGISTERED" },
    });
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    expect(await run("/email-otp/request-password-reset", { email: " Ada@example.com" })).toHaveProperty("context");
  });

  test("forgot password: the 6th try from one address in 30 minutes is refused with 429, never a pretend 'sent'", async () => {
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    for (let i = 0; i < 5; i++) expect(await run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from("198.51.100.7") })).toHaveProperty("context");
    await expect(run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from("198.51.100.7") })).rejects.toMatchObject({ statusCode: 429 });
    // The owner, from home, is not stopped by it.
    expect(await run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from("203.0.113.44") })).toHaveProperty("context");
  });

  test("forgot password: one email from everywhere together gets 15 in 30 minutes", async () => {
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    for (let i = 0; i < 15; i++) await run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from(`198.51.100.${i + 1}`) });
    await expect(run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from("203.0.113.1") })).rejects.toMatchObject({ statusCode: 429 });
  });

  test("send a new code: only for the sign-up kind, and only an account that is not confirmed gets one", async () => {
    await expect(run("/email-otp/send-verification-otp", { email: "ada@example.com", type: "forget-password" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(run("/email-otp/send-verification-otp", { email: "ada@example.com", type: "sign-in" })).rejects.toMatchObject({ statusCode: 400 });
    // Unknown, or already confirmed: nothing goes out (the answer is the same).
    expect(await run("/email-otp/send-verification-otp", { email: "ada@example.com", type: "email-verification" })).toEqual({ success: true });
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    expect(await run("/email-otp/send-verification-otp", { email: "ada@example.com", type: "email-verification" })).toEqual({ success: true });
    users["ada@example.com"] = { id: "u1", emailVerified: false };
    expect(await run("/email-otp/send-verification-otp", { email: "ada@example.com", type: "email-verification" })).toHaveProperty("context");
  });

  test("send a new code: the 6th in 30 minutes from one address is refused with 429", async () => {
    users["ada@example.com"] = { id: "u1", emailVerified: false };
    const body = { email: "ada@example.com", type: "email-verification" };
    for (let i = 0; i < 5; i++) await run("/email-otp/send-verification-otp", body, { request: from("198.51.100.7") });
    await expect(run("/email-otp/send-verification-otp", body, { request: from("198.51.100.7") })).rejects.toMatchObject({ statusCode: 429 });
    expect(await run("/email-otp/send-verification-otp", body, { request: from("203.0.113.44") })).toHaveProperty("context");
  });

  test("sign-up with an email that is already confirmed says so", async () => {
    env(GMAIL);
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    const adapter = rows();
    await expect(run("/sign-up/email", { email: "Ada@example.com", ...SIGN_UP }, { context: { adapter } })).rejects.toMatchObject({
      statusCode: 400,
      body: { code: "EMAIL_TAKEN" },
    });
    // Nothing is deleted, and a confirmed account does not use up the owner's codes.
    expect(adapter.deleteMany).not.toHaveBeenCalled();
    users["ada@example.com"].emailVerified = false;
    expect(await run("/sign-up/email", { email: "ada@example.com", ...SIGN_UP })).toHaveProperty("context");
  });

  test("sign-up again and again with one email: the 6th from one address in 30 minutes is refused with 429, and deletes nothing", async () => {
    env(GMAIL);
    users["ada@example.com"] = { id: "u1", emailVerified: false };
    for (let i = 0; i < 5; i++) await run("/sign-up/email", { email: "ada@example.com", ...SIGN_UP }, { request: from("198.51.100.7") });
    const adapter = rows();
    await expect(run("/sign-up/email", { email: "ada@example.com", ...SIGN_UP }, { request: from("198.51.100.7"), context: { adapter } })).rejects.toMatchObject({ statusCode: 429 });
    expect(adapter.deleteMany).not.toHaveBeenCalled();
  });

  test("sign-up and 'send a new code' share one count, 'forgot' has its own", async () => {
    env(GMAIL);
    users["ada@example.com"] = { id: "u1", emailVerified: false };
    const resend = { email: "ada@example.com", type: "email-verification" };
    for (let i = 0; i < 5; i++) await run("/email-otp/send-verification-otp", resend, { request: from("198.51.100.7") });
    await expect(run("/sign-up/email", { email: "ada@example.com", ...SIGN_UP }, { request: from("198.51.100.7") })).rejects.toMatchObject({ statusCode: 429 });
    expect(await run("/email-otp/request-password-reset", { email: "ada@example.com" }, { request: from("198.51.100.7") })).toHaveProperty("context");
  });

  test("the code only confirms an account together with its own password (a stranger's sign-up in between)", async () => {
    users["victim@example.com"] = { id: "u2", emailVerified: false };
    hashes.u2 = await hashPassword("the stranger's password");
    // The victim has the code from the mail, but their own password does not match the replaced account.
    await expect(
      run("/email-otp/verify-email", { email: "victim@example.com", otp: "123456", password: "the victim's own password" }),
    ).rejects.toMatchObject({ statusCode: 400, body: { code: "INVALID_OTP" } });
    // No password at all, or not a string: the same answer.
    await expect(run("/email-otp/verify-email", { email: "victim@example.com", otp: "123456" })).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });
    await expect(run("/email-otp/verify-email", { email: "victim@example.com", otp: "123456", password: 5 })).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });
    // An email nobody signed up with looks the same.
    await expect(run("/email-otp/verify-email", { email: "ghost@example.com", otp: "123456", password: "x" })).rejects.toMatchObject({ body: { code: "INVALID_OTP" } });
    // The right password goes on, and the email is normalised.
    const result = (await run("/email-otp/verify-email", { email: " Victim@example.com ", otp: "123456", password: "the stranger's password" })) as {
      context: { body: { email: string } };
    };
    expect(result.context.body.email).toBe("victim@example.com");
  });

  test("an account that is already confirmed cannot be 'confirmed' again by a code", async () => {
    users["ada@example.com"] = { id: "u1", emailVerified: true };
    hashes.u1 = await hashPassword("a long enough password");
    await expect(run("/email-otp/verify-email", { email: "ada@example.com", otp: "123456", password: "a long enough password" })).rejects.toMatchObject({
      body: { code: "INVALID_OTP" },
    });
  });

  test("sign-up replaces an account whose email was never confirmed, in one statement", async () => {
    env(GMAIL);
    const adapter = rows();
    await run("/sign-up/email", { email: " Ada@Example.com ", ...SIGN_UP }, { context: { adapter } });
    expect(adapter.deleteMany).toHaveBeenCalledTimes(1);
    expect(adapter.deleteMany).toHaveBeenCalledWith(ONE_DELETE);
  });

  test("forgetUnconfirmed asks for an unconfirmed account of that email only, with the email trimmed and lower-cased", async () => {
    const adapter = rows();
    await forgetUnconfirmed(adapter, " ADA@example.com");
    expect(adapter.deleteMany).toHaveBeenCalledTimes(1);
    expect(adapter.deleteMany).toHaveBeenCalledWith(ONE_DELETE);
  });

  test("a sign-up that Better Auth will refuse deletes nothing (short or long or no password, no name, no way to send mail)", async () => {
    env(GMAIL);
    const email = "ada@example.com";
    const refused = [
      { email, name: "Ada", password: "abc" },
      { email, name: "Ada", password: "a".repeat(MAX_PASSWORD + 1) },
      { email, name: "Ada" },
      { email, password: "a long enough password" },
      { email, name: 5, password: "a long enough password" },
    ];
    for (const body of refused) {
      const adapter = rows();
      await run("/sign-up/email", body, { context: { adapter } });
      expect(adapter.deleteMany).not.toHaveBeenCalled();
    }
    // The edges of the password length do work.
    for (const password of ["a".repeat(MIN_PASSWORD), "a".repeat(MAX_PASSWORD)]) {
      const adapter = rows();
      await run("/sign-up/email", { email, name: "Ada", password }, { context: { adapter } });
      expect(adapter.deleteMany).toHaveBeenCalledTimes(1);
    }
    // Without a way to send the confirmation, Better Auth refuses every sign-up.
    env();
    const adapter = rows();
    await run("/sign-up/email", { email, ...SIGN_UP }, { context: { adapter } });
    expect(adapter.deleteMany).not.toHaveBeenCalled();
  });

  test("sign-up: a name over 100 letters, or a picture, is refused before anything is stored", async () => {
    await expect(run("/sign-up/email", { email: "a@b.co", name: "A".repeat(101) })).rejects.toMatchObject({ statusCode: 400, body: { code: "INVALID_NAME" } });
    await expect(run("/sign-up/email", { email: "a@b.co", name: "Ada", image: "data:image/png;base64,AAAA" })).rejects.toMatchObject({ statusCode: 400 });
    expect(await run("/sign-up/email", { email: "a@b.co", name: "A".repeat(100) })).toHaveProperty("context");
    expect(await run("/sign-up/email", { email: "a@b.co" })).toHaveProperty("context");
  });

  test("a refused sign-up deletes nothing", async () => {
    env(GMAIL);
    const adapter = rows();
    await expect(run("/sign-up/email", { email: "a@b.co", ...SIGN_UP, name: "A".repeat(101) }, { context: { adapter } })).rejects.toBeDefined();
    await expect(run("/sign-up/email", { email: "a@b.co", ...SIGN_UP, callbackURL: "//evil.example" }, { context: { adapter } })).rejects.toBeDefined();
    expect(adapter.deleteMany).not.toHaveBeenCalled();
  });

  test("a login may end only at our own pages, also when it looks like another folder", async () => {
    const hostile = ["/..//evil.example", "/.//evil.example", "/x/..//evil.example", "/%2e%2e//evil.example", "/%2e//evil.example", "//evil.example", "https://evil.example", "/other", "/reset-password", "/auth/done?from=email"];
    for (const value of hostile) {
      for (const name of ["callbackURL", "redirectTo", "errorCallbackURL", "newUserCallbackURL"]) {
        await expect(run("/sign-up/email", { email: "a@b.co", [name]: value }), `${name} ${value} in the body`).rejects.toMatchObject({
          statusCode: 403,
          body: { code: "INVALID_CALLBACK_URL", message: "Invalid callbackURL" },
        });
        await expect(run("/get-session", undefined, { query: { [name]: value } }), `${name} ${value} in the query`).rejects.toMatchObject({ statusCode: 403 });
      }
    }
    // Not a string at all.
    await expect(run("/sign-in/social", { callbackURL: ["/"] })).rejects.toMatchObject({ statusCode: 403 });
  });

  test("our own pages are allowed, in the body and in the query, on every path", async () => {
    expect(ENDS).toEqual(["/", "/app", "/auth/done", "/auth/done?window=small"]);
    for (const value of ENDS) {
      expect(await run("/sign-up/email", { email: "a@b.co", callbackURL: value })).toHaveProperty("context");
      expect(await run("/sign-in/social", { provider: "google", callbackURL: value, errorCallbackURL: value })).toBeUndefined();
      expect(await run("/get-session", undefined, { query: { callbackURL: value } })).toBeUndefined();
    }
  });

  test("the code mails go to the person, the right words for each kind, from the plugin's own callback", async () => {
    const send = (buildOptions(fakePool).plugins[0].options as { sendVerificationOTP: (data: object, ctx?: unknown) => Promise<void> }).sendVerificationOTP;
    const ctx = { context: { internalAdapter } };
    users["ada@example.com"] = { id: "u1", emailVerified: false, name: "Ada" };
    await send({ email: "ada@example.com", otp: "111111", type: "email-verification" }, ctx);
    await send({ email: "ada@example.com", otp: "222222", type: "forget-password" }, ctx);
    // Not used by the app: sends nothing.
    await send({ email: "ada@example.com", otp: "333333", type: "sign-in" }, ctx);
    expect(sent.map((mail) => [mail.to, mail.subject])).toEqual([
      ["ada@example.com", "111111 is your BriefReady code"],
      ["ada@example.com", "222222 is your BriefReady password code"],
    ]);
    expect(sent[0].text.startsWith("Hi Ada,")).toBe(true);
  });

  test("codes sent by a login are counted too: 15 in 30 minutes for one email, then none", async () => {
    const send = (buildOptions(fakePool).plugins[0].options as { sendVerificationOTP: (data: object) => Promise<void> }).sendVerificationOTP;
    for (let i = 0; i < 20; i++) await send({ email: "Ada@example.com", otp: "111111", type: "email-verification" });
    expect(sent).toHaveLength(15);
  });

  test("a password reset tells the owner that the password changed", async () => {
    await buildOptions(fakePool).emailAndPassword.onPasswordReset({ user: { email: "ada@example.com" } });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(sent.map((mail) => mail.subject)).toEqual(["Your BriefReady password was changed"]);
  });
});

describe("with no keys", () => {
  test("getSessionUser answers null", async () => {
    const request = new Request("http://localhost/api/chats", { headers: { cookie: "better-auth.session_token=abc.def" } });
    await expect(getSessionUser(request)).resolves.toBeNull();
  });

  test("a database that cannot be reached is an error, not 'logged out' (the chats API then says try later)", async () => {
    const secret = "a-test-secret-of-more-than-32-characters";
    env({ DATABASE_URL: "postgres://nobody:nothing@127.0.0.1:1/none", BETTER_AUTH_SECRET: secret, CHATS_KEY: randomBytes(32).toString("base64") });
    // A cookie signed with our own secret, so the database really is asked.
    const signature = createHmac("sha256", secret).update("abc").digest("base64");
    const cookie = `better-auth.session_token=${encodeURIComponent(`abc.${signature}`)}`;
    await expect(getSessionUser(new Request("http://localhost/api/chats", { headers: { cookie } }))).rejects.toThrow();
  });
});
