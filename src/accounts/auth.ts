/**
 * The login server: Better Auth, made on first use (so `next build` and a site without keys never touch it).
 * Exports `getAuth`, `getPool` and `getSessionUser`. Never log a password, a token or an email's text here.
 */
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware, getIP, getSessionFromCtx } from "better-auth/api";
import { captcha } from "better-auth/plugins/captcha";
import { emailOTP } from "better-auth/plugins/email-otp";
import { after } from "next/server";
import { Pool } from "pg";
import {
  accountsReady,
  authSecret,
  authUrl,
  databaseUrl,
  emailCanBeSent,
  isDevelopment,
  isProduction,
  onVercel,
  socialKeys,
  trustedOrigins,
  turnstileKeys,
} from "@/accounts/config";
import { confirmCodeMail, passwordChangedMail, resetCodeMail, sendEmail } from "@/accounts/email";
import { hit, type Limit } from "@/accounts/limiter";
import { hashPassword, verifyPassword } from "@/accounts/password";
import { CODE_LENGTH, MAX_NAME, MAX_PASSWORD, MIN_PASSWORD, isDemoEmail } from "@/lib/account-types";

// ---- the rules (docs/ACCOUNTS.md, "Rate limits") ----

/** Each visitor, by address. Better Auth counts these. The key is the path. */
const VISITOR_LIMITS = {
  "/sign-in/email": { window: 60, max: 10 },
  "/sign-up/email": { window: 600, max: 10 },
  "/email-otp/send-verification-otp": { window: 600, max: 5 },
  "/email-otp/verify-email": { window: 600, max: 20 },
  "/email-otp/request-password-reset": { window: 600, max: 10 },
  "/email-otp/reset-password": { window: 600, max: 20 },
  // Better Auth's own default for the paths below is 3 in 10 seconds. The plan says 100 a minute.
  "/sign-in/social": { window: 60, max: 100 },
  "/change-password": { window: 60, max: 100 },
  "/change-email": { window: 60, max: 100 },
  // A password can be tried here by someone with a stolen session, so it is as tight as logging in.
  "/delete-user": { window: 600, max: 5 },
} as const;
const EVERYTHING_ELSE = { window: 60, max: 100 } as const;
/** Paths with no rule of their own (made-up ones too) share this name in the count. */
const OTHER_PATHS = "other";

/** Each email, by our own hook. */
export const EMAIL_LIMITS = {
  /** One address trying one email. */
  login: { max: 10, windowSeconds: 15 * 60 },
  /** One email, from everywhere. High, or a stranger could lock the owner out with ten wrong tries. */
  loginAnywhere: { max: 100, windowSeconds: 15 * 60 },
} satisfies Record<string, Limit>;

/**
 * Codes sent to one email, by our own hook: for this email from this address, and (higher) from everywhere, so a
 * stranger who uses up the first cannot stop the owner from another address. Sign-up and "send a new code" share one
 * count, "forgot password" has its own.
 */
export const CODE_LIMITS = {
  here: { max: 5, windowSeconds: 30 * 60 },
  anywhere: { max: 15, windowSeconds: 30 * 60 },
} satisfies Record<string, Limit>;

// ---- small helpers ----

/** Runs after the answer was sent. Outside a request (a script, a test) it just runs. */
function inBackground(task: Promise<unknown>): void {
  try {
    after(task);
  } catch {
    task.catch(() => {});
  }
}

/** We never use the provider's tokens after login, so none are kept. What is kept (nothing) would be encrypted anyway. */
const TOKEN_FIELDS = ["accessToken", "refreshToken", "idToken", "accessTokenExpiresAt", "refreshTokenExpiresAt"];
function withoutTokens(data: Record<string, unknown>) {
  const nulls: Record<string, null> = {};
  for (const field of TOKEN_FIELDS) if (data[field] != null) nulls[field] = null;
  return { data: nulls };
}

/** The shared demo account stays for the next visitor: nobody can delete it or reset its password. */
const demoLocked = () =>
  new APIError("FORBIDDEN", { code: "DEMO_ACCOUNT", message: "The demo account can't be changed or deleted." });

/** Someone who has a password must type it to delete the account. A fresh login alone is for Google and GitHub people. */
async function passwordForDelete(ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]): Promise<void> {
  const session = await getSessionFromCtx(ctx);
  if (session && isDemoEmail(session.user.email)) throw demoLocked();
  const body = ctx.body as { password?: unknown } | null | undefined;
  if (typeof body?.password === "string" && body.password) return;
  if (!session) return; // Better Auth answers "not logged in".
  const accounts = await ctx.context.internalAdapter.findAccounts(session.user.id);
  if (accounts.some((account) => account.providerId === "credential" && account.password)) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Invalid password" });
  }
}

/** The only places a link or a login may end at. Better Auth accepts "/..//other.site" and then sends people there. */
export const ENDS = ["/", "/app", "/auth/done", "/auth/done?window=small"];
function checkEnds(ctx: { body?: unknown; query?: unknown }): void {
  for (const from of [ctx.body, ctx.query] as (Record<string, unknown> | null | undefined)[]) {
    for (const name of ["callbackURL", "redirectTo", "errorCallbackURL", "newUserCallbackURL"]) {
      const value = from?.[name];
      if (value !== undefined && !ENDS.includes(value as string)) {
        throw new APIError("FORBIDDEN", { code: "INVALID_CALLBACK_URL", message: "Invalid callbackURL" });
      }
    }
  }
}

const normalise = (email: string) => email.trim().toLowerCase();

/** The part of Better Auth's database layer that this needs. */
type Rows = {
  deleteMany(data: { model: string; where: { field: string; value: string | boolean }[] }): Promise<unknown>;
};

/**
 * Deletes an account whose email nobody ever confirmed. Nobody could log in to it, so nothing is lost.
 * One statement, so a link opened in between cannot lose a confirmed account. Its sessions, accounts and chats go with
 * it (ON DELETE CASCADE).
 */
export async function forgetUnconfirmed(rows: Rows, email: string): Promise<void> {
  await rows.deleteMany({
    model: "user",
    where: [
      { field: "email", value: normalise(email) },
      { field: "emailVerified", value: false },
    ],
  });
}

const tooMany = (retryAfter: number) =>
  new APIError("TOO_MANY_REQUESTS", { message: "Too many requests. Please try again later." }, { "X-Retry-After": String(retryAfter) });

const codeError = (code: "INVALID_OTP" | "EMAIL_TAKEN" | "EMAIL_NOT_REGISTERED") =>
  new APIError("BAD_REQUEST", { code, message: code });

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/**
 * May one more code go out to this email? Counted for this email from this address, and (higher) from everywhere.
 * Over a limit the answer is 429, never a pretend "sent".
 */
async function countCode(ctx: HookContext, kind: "confirm" | "forgot", email: string): Promise<void> {
  const address = (ctx.request && getIP(ctx.request, ctx.context.options)) || "unknown";
  const here = await hit(`code-${kind}:${email}|${address}`, CODE_LIMITS.here);
  const result = here.allowed ? await hit(`code-${kind}:${email}`, CODE_LIMITS.anywhere) : here;
  if (!result.allowed) throw tooMany(result.retryAfter);
}

/**
 * The code only confirms an account together with ITS password. Otherwise a stranger who signs up again with the
 * victim's email (which replaces the victim's unconfirmed account) would get an account confirmed with the stranger's
 * password by the victim's own code. Checked BEFORE the code is used up. Every failure looks like a wrong code.
 */
async function checkPasswordOfUnconfirmed(ctx: HookContext, email: string, password: unknown): Promise<void> {
  const found = await ctx.context.internalAdapter.findUserByEmail(email);
  const user = found?.user;
  let right = false;
  if (user && !user.emailVerified && typeof password === "string" && password) {
    const accounts = await ctx.context.internalAdapter.findAccounts(user.id);
    const hash = accounts.find((account) => account.providerId === "credential")?.password;
    right = typeof hash === "string" && (await verifyPassword({ hash, password }));
  }
  if (!right) throw codeError("INVALID_OTP");
}

const PATHS_WITH_EMAIL = new Set([
  "/sign-in/email",
  "/sign-up/email",
  "/email-otp/send-verification-otp",
  "/email-otp/verify-email",
  "/email-otp/request-password-reset",
  "/email-otp/reset-password",
]);

/** Per-email limits and checks. Runs before Better Auth's own code for these paths. */
export const emailHook = createAuthMiddleware(async (ctx) => {
  const path = ctx.path;
  checkEnds(ctx);
  if (path === "/delete-user") return passwordForDelete(ctx);
  if (!PATHS_WITH_EMAIL.has(path)) return;
  const body = ctx.body as { email?: unknown } | null | undefined;
  if (typeof body?.email !== "string") return;
  // Trim and lower case first, so "A@x.com " and "a@x.com" are one person for the limits and for the lookup.
  const email = normalise(body.email);

  if (path === "/sign-in/email") {
    // Every try counts, known email or not, so the count tells nothing. A correct password inside the limit works.
    // Counted for this email from this address, so a stranger cannot lock the owner out from somewhere else.
    const address = (ctx.request && getIP(ctx.request, ctx.context.options)) || "unknown";
    const here = await hit(`login-email:${email}|${address}`, EMAIL_LIMITS.login);
    const result = here.allowed ? await hit(`login-email:${email}`, EMAIL_LIMITS.loginAnywhere) : here;
    if (!result.allowed) throw tooMany(result.retryAfter);
  } else if (path === "/sign-up/email") {
    // A name or a picture of any size would be stored before anyone confirmed the email.
    const { name, image } = body as { name?: unknown; image?: unknown };
    if (image !== undefined || (typeof name === "string" && name.length > MAX_NAME)) {
      throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message: "That name is too long." });
    }
    const { password } = body as { password?: unknown };
    const canWork =
      emailCanBeSent() &&
      typeof name === "string" &&
      typeof password === "string" &&
      password.length >= MIN_PASSWORD &&
      password.length <= MAX_PASSWORD;
    if (canWork) {
      // An email that is confirmed belongs to its owner (the owner asked for this to be said plainly).
      const found = await ctx.context.internalAdapter.findUserByEmail(email);
      if (found?.user.emailVerified) throw codeError("EMAIL_TAKEN");
      await countCode(ctx, "confirm", email);
      // An account nobody ever confirmed belongs to nobody. The newest sign-up replaces it, with its own password, and
      // the older code stops working. Only for a sign-up that can work: a refused one must not delete anything.
      await forgetUnconfirmed(ctx.context.adapter, email);
    }
  } else if (path === "/email-otp/send-verification-otp") {
    // Only "send a new sign-up code", and only to an account nobody has confirmed yet.
    if ((body as { type?: unknown }).type !== "email-verification") {
      throw new APIError("BAD_REQUEST", { code: "INVALID_TYPE", message: "Invalid type" });
    }
    await countCode(ctx, "confirm", email);
    const found = await ctx.context.internalAdapter.findUserByEmail(email);
    if (!found || found.user.emailVerified) return ctx.json({ success: true });
  } else if (path === "/email-otp/verify-email") {
    await checkPasswordOfUnconfirmed(ctx, email, (body as { password?: unknown }).password);
  } else if (path === "/email-otp/request-password-reset" || path === "/email-otp/reset-password") {
    if (isDemoEmail(email)) throw demoLocked();
    if (path === "/email-otp/reset-password") return { context: { body: { ...body, email } } };
    await countCode(ctx, "forgot", email);
    // The owner asked for a plain answer for an email nobody registered.
    if (!(await ctx.context.internalAdapter.findUserByEmail(email))) throw codeError("EMAIL_NOT_REGISTERED");
  }
  return { context: { body: { ...body, email } } };
});

// ---- Better Auth ----

/** All of the settings. A plain function of the pool, so a test can read them without a database. */
export function buildOptions(pool: Pool) {
  const google = socialKeys("google");
  const github = socialKeys("github");
  const turnstile = turnstileKeys();
  const options = {
    appName: "BriefReady",
    baseURL: authUrl(),
    basePath: "/api/auth",
    secret: authSecret(),
    trustedOrigins: trustedOrigins(),
    database: pool,
    telemetry: { enabled: false },
    // The app uses none of these. Each one is a way in for someone with a stolen or logged-out session.
    disabledPaths: [
      // Codes replace links, and the other ways in by code are not used.
      "/request-password-reset",
      "/reset-password",
      "/verify-email",
      "/send-verification-email",
      "/sign-in/email-otp",
      "/email-otp/check-verification-otp",
      "/forget-password/email-otp",
      "/email-otp/request-email-change",
      "/email-otp/change-email",
      "/update-user",
      "/update-session",
      "/change-email",
      "/change-password",
      "/list-sessions",
      "/revoke-session",
      "/revoke-sessions",
      "/revoke-other-sessions",
      "/link-social",
      "/unlink-account",
      "/get-access-token",
      "/refresh-token",
      "/account-info",
      "/verify-password",
      "/delete-user/callback",
    ],
    // A reset token read from the database must not be usable. Only its hash is kept.
    verification: { storeIdentifier: "hashed" as const },
    // Better Auth logs the whole database error, which can hold an email. Keep the message only.
    logger: {
      level: "warn" as const,
      log: (...[level, message]: [string, string, ...unknown[]]) => console[level === "error" ? "error" : "warn"](`[auth] ${message}`),
    },
    // Most people are sent here after a provider error, in the same small window as a success.
    onAPIError: { errorURL: `${authUrl()}/auth/done` },

    emailAndPassword: {
      // Without a way to send the confirmation, nobody could confirm: no sign-ups at all.
      enabled: emailCanBeSent(),
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: MAX_PASSWORD,
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: verifyPassword },
      onPasswordReset: async ({ user }: { user: { name?: string | null; email: string } }) => {
        inBackground(sendEmail(passwordChangedMail(user), "password changed"));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // A login with the right password and an unconfirmed email sends a new code (then answers "not verified").
      sendOnSignIn: true,
      // Safe now that no link can confirm an account: the code needs the account's own password (see emailHook).
      autoSignInAfterVerification: true,
    },

    socialProviders: {
      ...(google
        ? {
            google: {
              ...google,
              // Google says this person owns the email, so an unconfirmed account in its way was made by someone else.
              mapProfileToUser: async (profile: { email?: string; email_verified?: boolean }) => {
                if (profile.email && profile.email_verified === true) {
                  await forgetUnconfirmed((await getAuth().$context).adapter, profile.email);
                }
                return {};
              },
            },
          }
        : {}),
      ...(github ? { github } : {}),
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // The account takeover this stops: a stranger signs up with the owner's email, and the owner opens the
        // confirmation mail (it is a real mail from us). The account is then confirmed with the STRANGER's password.
        // If Google or GitHub could join it, the stranger's password would still open the owner's account. So a
        // provider login never joins an account that was made another way (error=account_not_linked). The owner
        // uses Forgot password, which ends the stranger's password and sessions.
        disableImplicitLinking: true,
        // Kept as well, so nobody removes one of the two by accident. No `trustedProviders` either.
        requireLocalEmailVerified: true,
      },
    },
    databaseHooks: {
      account: {
        create: { before: async (account: Record<string, unknown>) => withoutTokens(account) },
        update: { before: async (account: Record<string, unknown>) => withoutTokens(account) },
      },
    },

    session: {
      // Stays logged in until Log out: 30 days, renewed each day the app is used.
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      // Five minutes of signed cookie saves a database read on most requests. getSessionUser() skips it.
      cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "jwt" as const },
    },
    user: {
      // Password users type their password. Everyone else needs a login from the last day (session.freshAge).
      deleteUser: { enabled: true },
      // A provider that does not say the email is confirmed must not make an account in that email's name.
      validateUserInfo: async ({ user, source }: { user: { emailVerified?: boolean | null }; source: { method: string; action: string } }) =>
        source.method === "oauth" && source.action === "create-user" && !user.emailVerified
          ? { error: "email_not_verified" }
          : undefined,
    },

    rateLimit: {
      // Better Auth turns itself off in development. These limits must work there too.
      enabled: true,
      window: EVERYTHING_ELSE.window,
      max: EVERYTHING_ELSE.max,
      customRules: { ...VISITOR_LIMITS },
      customStorage: {
        consume: async (key: string, rule: { window: number; max: number }) => {
          // The key is "address|path". A made-up path has no rule, so it would get a count of its own and never be
          // limited (and would fill the memory). indexOf, not lastIndexOf: a made-up path can hold a "|".
          const at = key.indexOf("|");
          const path = key.slice(at + 1);
          // A made-up path is given a short window by Better Auth (10 seconds for ones that start with /sign-in), so
          // its rule is not used: they all get the rule of "everything else", or the count would restart too soon.
          const known = Object.hasOwn(VISITOR_LIMITS, path);
          const { max, window } = known ? rule : EVERYTHING_ELSE;
          const result = await hit(`auth:${key.slice(0, at)}|${known ? path : OTHER_PATHS}`, { max, windowSeconds: window });
          return { allowed: result.allowed, retryAfter: result.allowed ? null : result.retryAfter };
        },
      },
    },
    advanced: {
      // Emails are sent after the answer, so the time taken does not show whether an account exists.
      backgroundTasks: { handler: inBackground },
      useSecureCookies: isProduction(),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" as const },
      // On Vercel the visitor's address comes from x-vercel-forwarded-for only: the visitor cannot set it.
      ipAddress: onVercel() ? { ipAddressHeaders: ["x-vercel-forwarded-for"] } : {},
    },
    hooks: { before: emailHook },
    plugins: [
      emailOTP({
        otpLength: CODE_LENGTH,
        expiresIn: 10 * 60,
        allowedAttempts: 5,
        storeOTP: "hashed",
        disableSignUp: true,
        overrideDefaultEmailVerification: true,
        // Our limits are in VISITOR_LIMITS (customRules win over the plugin's own).
        sendVerificationOTP: async ({ email, otp, type }, ctx) => {
          if (type !== "email-verification" && type !== "forget-password") return;
          const found = await ctx?.context.internalAdapter.findUserByEmail(email).catch(() => null);
          const person = { name: found?.user.name, email };
          if (type === "email-verification") {
            // A last stop for codes sent by a login (which the hook does not count).
            if (!(await hit(`code-sent:${normalise(email)}`, CODE_LIMITS.anywhere)).allowed) return;
            await sendEmail(confirmCodeMail(person, otp), "confirm code");
          } else {
            await sendEmail(resetCodeMail(person, otp), "reset code");
          }
        },
      }),
      // The two paths that send an email to any address a visitor types. Our rate limits run before this check.
      ...(turnstile
        ? [
            captcha({
              provider: "cloudflare-turnstile",
              secretKey: turnstile.secretKey,
              endpoints: ["/sign-up/email", "/email-otp/request-password-reset"],
            }),
          ]
        : []),
    ],
  } satisfies BetterAuthOptions;
  return options;
}

function createAuth(pool: Pool) {
  return betterAuth(buildOptions(pool));
}

export type Auth = ReturnType<typeof createAuth>;

interface Instance {
  /** Changes when a key changes, so a new .env.local on a laptop is picked up. */
  signature: string;
  /** The settings it was made from. In development a changed file means new settings, so a new instance. */
  build: string;
  pool: Pool;
  auth: Auth;
}

const STORE = Symbol.for("briefready.auth");
type Holder = { [STORE]?: Instance };
// In development a hot reload runs this file again. Keeping the instance on globalThis stops it opening a new pool each time.
const holder: Holder = isDevelopment() ? (globalThis as Holder) : {};

function signature(): string {
  const turnstile = turnstileKeys();
  return [
    databaseUrl(),
    authSecret(),
    authUrl(),
    socialKeys("google")?.clientId,
    socialKeys("github")?.clientId,
    turnstile?.siteKey,
    turnstile?.secretKey,
  ].join("|");
}

function instance(): Instance {
  if (!accountsReady()) throw new Error("Accounts are not set up.");
  const current = holder[STORE];
  const now = signature();
  // Compares the source text (without the bundler's names and numbers), not the function itself. In development the
  // pages and the API routes are separate bundles, each with its own copy of this file. They must share one instance,
  // or they close each other's pool.
  const build = String(buildOptions).replace(/__TURBOPACK__[\w$]*/g, "").replace(/\d+/g, "");
  if (current && current.signature === now && current.build === build) return current;
  // A little later, so a request that is still using the old pool can finish.
  if (current) setTimeout(() => void current.pool.end().catch(() => {}), 60_000).unref();

  const pool = new Pool({
    connectionString: databaseUrl(),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  // An idle connection dropped by the database must not crash the server.
  pool.on("error", () => console.error("[auth] A database connection was dropped."));
  const made: Instance = { signature: now, build, pool, auth: createAuth(pool) };
  holder[STORE] = made;
  return made;
}

/** Throws when accounts are not set up. Check `accountsReady()` first. */
export const getAuth = (): Auth => instance().auth;
export const getPool = (): Pool => instance().pool;

/**
 * Who is logged in, read from the DATABASE and not from the 5-minute cookie. A device that was logged out stops
 * working at once. null for no login and for a bad cookie. THROWS when the database cannot be reached: "I can't tell"
 * is not "logged out", and the screen would stop saving if it were told so.
 */
export async function getSessionUser(request: Pick<Request, "headers">): Promise<{ id: string } | null> {
  if (!accountsReady()) return null;
  const session = await getAuth().api.getSession({
    headers: request.headers,
    // The database, not the cookie. And no write to the session row on every call.
    query: { disableCookieCache: true, disableRefresh: true },
  });
  return session?.user ? { id: session.user.id } : null;
}
