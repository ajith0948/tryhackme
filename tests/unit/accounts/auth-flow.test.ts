/**
 * The whole login flow against a real Postgres. Skipped unless TEST_DATABASE_URL is set
 * (the tables come from `npm run db:setup` run once with DATABASE_URL set to it).
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("../../../src/accounts/email", async (original) => ({
  ...(await original<typeof import("../../../src/accounts/email")>()),
  sendEmail: async (mail: { to: string; subject: string; text: string }) => {
    sent.push({ to: mail.to, subject: mail.subject, text: mail.text });
  },
}));

const databaseUrl = process.env.TEST_DATABASE_URL;
const BASE = "http://localhost:3000";
const PASSWORD = "correct horse 99";
const NEW_PASSWORD = "brand new pass 77";
const email = `flow-${Date.now().toString(36)}@example.test`;

describe.skipIf(!databaseUrl)("login flow with Postgres", () => {
  let handler: (request: Request) => Promise<Response>;
  let sessionUser: (request: Request) => Promise<{ id: string } | null>;
  let end: () => Promise<void>;
  let query: (sql: string, values: unknown[]) => Promise<unknown>;
  let ip = 20;

  async function send(method: string, path: string, body?: unknown, cookie = "") {
    const headers: Record<string, string> = { origin: BASE, "x-forwarded-for": `198.51.100.${ip++ % 250}` };
    if (body) headers["content-type"] = "application/json";
    if (cookie) headers.cookie = cookie;
    const response = await handler(
      new Request(`${BASE}/api/auth/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" }),
    );
    // The plugin sends its emails in the background, after the answer. Let them arrive before the test looks.
    await new Promise((done) => setTimeout(done, 50));
    return response;
  }
  const cookieOf = (response: Response) =>
    response.headers.getSetCookie().map((line) => line.split(";")[0]).filter((pair) => !pair.endsWith("=")).join("; ");
  /** The newest six-digit code mailed to this address, from the subject. */
  const codeFor = (to: string, kind: "confirm" | "reset") =>
    sent
      .filter((mail) => mail.to === to && mail.subject.includes(kind === "confirm" ? "is your BriefReady code" : "is your BriefReady password code"))
      .map((mail) => /^(\d{6}) /.exec(mail.subject)?.[1])
      .at(-1);
  const wrongCode = (code?: string) => (code === "000000" ? "111111" : "000000");
  const asRequest = (cookie: string) => new Request(`${BASE}/api/chats`, { headers: { cookie } });

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", databaseUrl!);
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(40));
    vi.stubEnv("BETTER_AUTH_URL", BASE);
    vi.stubEnv("CHATS_KEY", randomBytes(32).toString("base64"));
    for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "G_MAIL_ID", "APP_PASSWORD"]) {
      vi.stubEnv(name, "");
    }
    // Email login is on only when an email can be sent. The emails are caught above, never sent.
    vi.stubEnv("GMAIL_USER", "test@example.test");
    vi.stubEnv("GMAIL_APP_PASSWORD", "not-a-real-password");
    const { getAuth, getPool, getSessionUser } = await import("../../../src/accounts/auth");
    handler = (request) => getAuth().handler(request);
    sessionUser = getSessionUser;
    query = async (sql, values) => getPool().query(sql, values);
    end = () => getPool().end();
  });

  afterAll(async () => {
    await query?.('DELETE FROM "user" WHERE email = $1', [email]);
    await end?.();
    vi.unstubAllEnvs();
  });

  test("sign up, confirm by code, log out, log in, wrong password", async () => {
    let response = await send("POST", "sign-up/email", { name: "Flow", email, password: PASSWORD });
    expect(response.status).toBe(200);
    const code = codeFor(email, "confirm");
    expect(code).toBeDefined();

    // Right password but not confirmed: refused, and a new code is mailed.
    response = await send("POST", "sign-in/email", { email, password: PASSWORD });
    expect(response.status).toBe(403);
    const fresh = codeFor(email, "confirm");

    expect((await send("POST", "email-otp/verify-email", { email, otp: wrongCode(fresh), password: PASSWORD })).status).toBe(400);
    // The right code with some other password does nothing.
    expect((await send("POST", "email-otp/verify-email", { email, otp: fresh, password: "not the password 1" })).status).toBe(400);
    response = await send("POST", "email-otp/verify-email", { email, otp: fresh, password: PASSWORD });
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    const user = await sessionUser(asRequest(cookie));
    expect(user?.id).toBeTruthy();

    response = await send("POST", "sign-out", {}, cookie);
    expect(response.status).toBe(200);
    // Logged out at once: the database is asked, not the 5-minute cookie.
    expect(await sessionUser(asRequest(cookie))).toBeNull();

    expect((await send("POST", "sign-in/email", { email, password: "wrong wrong wrong" })).status).toBe(401);
    response = await send("POST", "sign-in/email", { email: email.toUpperCase(), password: PASSWORD });
    expect(response.status).toBe(200);
    expect((await sessionUser(asRequest(cookieOf(response))))?.id).toBe(user?.id);
  });

  test("an email that is confirmed cannot be signed up again", async () => {
    const response = await send("POST", "sign-up/email", { name: "Someone else", email, password: "another password 1" });
    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("EMAIL_TAKEN");
    const rows = (await query('SELECT count(*)::int AS n FROM "user" WHERE email = $1', [email])) as { rows: { n: number }[] };
    expect(rows.rows[0].n).toBe(1);
  });

  test("forgot password: an unknown email is said so, then a code resets the password once, old sessions end", async () => {
    const login = await send("POST", "sign-in/email", { email, password: PASSWORD });
    const oldCookie = cookieOf(login);
    expect(await sessionUser(asRequest(oldCookie))).not.toBeNull();

    const unknown = await send("POST", "email-otp/request-password-reset", { email: `nobody-${email}` });
    expect(unknown.status).toBe(400);
    expect((await unknown.json()).code).toBe("EMAIL_NOT_REGISTERED");
    expect((await send("POST", "email-otp/request-password-reset", { email })).status).toBe(200);
    const code = codeFor(email, "reset")!;
    expect(code).toBeDefined();

    expect((await send("POST", "email-otp/reset-password", { email, otp: wrongCode(code), password: NEW_PASSWORD })).status).toBe(400);
    expect((await send("POST", "email-otp/reset-password", { email, otp: code, password: NEW_PASSWORD })).status).toBe(200);
    expect(sent.some((mail) => mail.to === email && mail.subject.includes("password was changed"))).toBe(true);
    // The code is used up.
    expect((await send("POST", "email-otp/reset-password", { email, otp: code, password: NEW_PASSWORD + "!" })).status).toBe(400);

    expect((await send("POST", "sign-in/email", { email, password: PASSWORD })).status).toBe(401);
    expect((await send("POST", "sign-in/email", { email, password: NEW_PASSWORD })).status).toBe(200);
    expect(await sessionUser(asRequest(oldCookie))).toBeNull();
  });

  test("the stranger's sign-up: the victim's code needs the password of the account it was made for", async () => {
    const target = `takeover-${email}`;
    // A stranger signs up first with the victim's email. Then the victim signs up for real, which replaces it.
    expect((await send("POST", "sign-up/email", { name: "Stranger", email: target, password: "stranger password 1" })).status).toBe(200);
    expect((await send("POST", "sign-up/email", { name: "Victim", email: target, password: "victim password 1" })).status).toBe(200);
    const rows = (await query('SELECT count(*)::int AS n FROM "user" WHERE email = $1', [target])) as { rows: { n: number }[] };
    expect(rows.rows[0].n).toBe(1);
    const code = codeFor(target, "confirm");
    // Between the two sign-ups, the stranger signs up AGAIN: the victim's account is replaced by the stranger's.
    expect((await send("POST", "sign-up/email", { name: "Stranger", email: target, password: "stranger password 1" })).status).toBe(200);
    const strangers = codeFor(target, "confirm");
    // The victim's old code and password do nothing.
    expect(strangers).not.toBe(code);
    expect((await send("POST", "email-otp/verify-email", { email: target, otp: strangers, password: "victim password 1" })).status).toBe(400);
    expect((await send("POST", "sign-in/email", { email: target, password: "victim password 1" })).status).toBe(401);
    await query('DELETE FROM "user" WHERE email = $1', [target]);
  });

  test("a Google login that proves the email replaces an unconfirmed account; one that does not, leaves it", async () => {
    const target = `google-${email}`;
    await send("POST", "sign-up/email", { name: "Stranger", email: target, password: "stranger password 1" });
    const { buildOptions, getPool } = await import("../../../src/accounts/auth");
    vi.stubEnv("GOOGLE_CLIENT_ID", "test-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-secret");
    const { google } = buildOptions(getPool()).socialProviders as { google: { mapProfileToUser(profile: object): Promise<object> } };
    const count = async () => ((await query('SELECT count(*)::int AS n FROM "user" WHERE email = $1', [target])) as { rows: { n: number }[] }).rows[0].n;

    await google.mapProfileToUser({ email: target, email_verified: false });
    expect(await count()).toBe(1);
    await google.mapProfileToUser({ email: target, email_verified: true });
    expect(await count()).toBe(0);
  });

  test("the code is not kept as it is, and the link and code routes we do not use are not there", async () => {
    const target = `stored-${email}`;
    await send("POST", "sign-up/email", { name: "Rita", email: target, password: PASSWORD });
    const code = codeFor(target, "confirm")!;
    const stored = (await query("SELECT value FROM verification WHERE value LIKE $1", [`%${code}%`])) as { rowCount: number };
    expect(stored.rowCount).toBe(0);
    for (const path of ["verify-email", "send-verification-email", "request-password-reset", "reset-password", "sign-in/email-otp", "email-otp/check-verification-otp"]) {
      expect((await send("POST", path, { email: target, otp: code })).status, path).toBe(404);
    }
    await query('DELETE FROM "user" WHERE email = $1', [target]);
  });

  test("routes the app never uses are not there", async () => {
    const login = await send("POST", "sign-in/email", { email, password: NEW_PASSWORD });
    const cookie = cookieOf(login);
    expect((await send("POST", "update-user", { name: "Hacker" }, cookie)).status).toBe(404);
    expect((await send("POST", "change-password", { currentPassword: NEW_PASSWORD, newPassword: "x".repeat(12) }, cookie)).status).toBe(404);
    expect((await send("GET", "list-sessions", undefined, cookie)).status).toBe(404);
    expect((await send("GET", "list-accounts", undefined, cookie)).status).toBe(200);
  });

  test("a stranger cannot fill the memory or get round the limits with made-up paths", async () => {
    const statuses: number[] = [];
    // One address: `send` gives every call a new one.
    const request = (i: number) => new Request(`${BASE}/api/auth/made-up-${i}`, { headers: { origin: BASE, "x-forwarded-for": "203.0.113.77" } });
    for (let i = 0; i < 120; i++) statuses.push((await handler(request(i))).status);
    expect(statuses.filter((status) => status === 404)).toHaveLength(100);
    expect(statuses.filter((status) => status === 429)).toHaveLength(20);
  });

  test("a Google login cannot join an account that was made another way, confirmed or not (the takeover)", async () => {
    // An attacker signs up with the victim's email and never verifies it. Then the victim logs in with Google.
    const victim = `victim-${email}`;
    expect((await send("POST", "sign-up/email", { name: "Attacker", email: victim, password: "attacker password 1" })).status).toBe(200);
    const { getAuth, getPool } = await import("../../../src/accounts/auth");
    const { handleOAuthUserInfo } = await import("better-auth/oauth2");
    const context = await getAuth().$context;
    const google = (id: string) => ({
      userInfo: { id, email: victim, name: "Victim", emailVerified: true },
      account: { providerId: "google", accountId: id, accessToken: "provider-token" },
      callbackURL: "/",
      disableSignUp: false,
    });
    // Better Auth takes the endpoint context; these tests need only its context.
    const c = { context } as unknown as Parameters<typeof handleOAuthUserInfo>[0];

    const refused = await handleOAuthUserInfo(c, google("google-victim-1"));
    expect(refused.error).toBe("account not linked");
    const rows = (await getPool().query('SELECT "emailVerified" AS verified FROM "user" WHERE email = $1', [victim])).rows;
    expect(rows).toEqual([{ verified: false }]);
    const linked = await getPool().query('SELECT 1 FROM account a JOIN "user" u ON u.id = a."userId" WHERE u.email = $1 AND a."providerId" = $2', [victim, "google"]);
    expect(linked.rowCount).toBe(0);

    // Even when the owner opens the link (the account is then confirmed, with the STRANGER's password), Google or
    // GitHub does not join it: the stranger's password would still open it. Forgot password is the way in.
    await getPool().query('UPDATE "user" SET "emailVerified" = true WHERE email = $1', [victim]);
    const accepted = await handleOAuthUserInfo(c, google("google-victim-1"));
    expect(accepted.error).toBe("account not linked");
    const joined = await getPool().query('SELECT 1 FROM account a JOIN "user" u ON u.id = a."userId" WHERE u.email = $1 AND a."providerId" = $2', [victim, "google"]);
    expect(joined.rowCount).toBe(0);
    await getPool().query('DELETE FROM "user" WHERE email = $1', [victim]);
  });
});
