/**
 * The login server: Better Auth, made on first use (so `next build` and a site without keys never touch it).
 * Exports `getAuth`, `getPool` and `getSessionUser`. Never log a password, a token or an email's text here.
 */
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware, getIP, getSessionFromCtx } from "better-auth/api";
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
} from "@/accounts/config";
import {
  passwordChangedMail,
  resetMail,
  sendEmail,
  triedToSignUpMail,
  verificationMail,
} from "@/accounts/email";
import { hit, type Limit } from "@/accounts/limiter";
import { hashPassword, verifyPassword } from "@/accounts/password";
import { MAX_NAME, MAX_PASSWORD, MIN_PASSWORD } from "@/lib/account-types";

// ---- the rules (docs/ACCOUNTS.md, "Rate limits") ----

/** Each visitor, by address. Better Auth counts these. The key is the path. */
const VISITOR_LIMITS = {
  "/sign-in/email": { window: 60, max: 10 },
  "/sign-up/email": { window: 600, max: 5 },
  "/request-password-reset": { window: 600, max: 5 },
  "/reset-password": { window: 600, max: 10 },
  "/send-verification-email": { window: 600, max: 3 },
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
  // As long as a reset link lives, so a stranger who uses up the tries always leaves a working link in the inbox.
  forgot: { max: 3, windowSeconds: 30 * 60 },
  /** Emails sent because someone signed up with this email (to its owner, or a new confirmation link). */
  signUpAgain: { max: 3, windowSeconds: 60 * 60 },
  /** The same, for one email from everywhere. Higher, or a stranger could use up the owner's emails with three sign-ups. */
  signUpAgainAnywhere: { max: 10, windowSeconds: 60 * 60 },
  resend: { max: 3, windowSeconds: 60 * 60 },
} satisfies Record<string, Limit>;

/** The same words Better Auth uses for "forgot password", so a blocked try looks like any other. */
const FORGOT_ANSWER = {
  status: true,
  message: "If this email exists in our system, check your email for the reset link",
};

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

/** Someone who has a password must type it to delete the account. A fresh login alone is for Google and GitHub people. */
async function passwordForDelete(ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]): Promise<void> {
  const body = ctx.body as { password?: unknown } | null | undefined;
  if (typeof body?.password === "string" && body.password) return;
  const session = await getSessionFromCtx(ctx);
  if (!session) return; // Better Auth answers "not logged in".
  const accounts = await ctx.context.internalAdapter.findAccounts(session.user.id);
  if (accounts.some((account) => account.providerId === "credential" && account.password)) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Invalid password" });
  }
}

/** The only places a link or a login may end at. Better Auth accepts "/..//other.site" and then sends people there. */
export const ENDS = ["/", "/auth/done", "/auth/done?window=small", "/auth/done?from=email", "/reset-password"];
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

/** Where the visitor's address is read from. The same as in the settings below. */
const addressOptions = () => ({ advanced: { ipAddress: onVercel() ? { ipAddressHeaders: ["x-vercel-forwarded-for"] } : {} } });

/**
 * May one more email go out because someone signed up with this email? Counted for this email from this address, and
 * (higher) from everywhere, so a stranger who uses up the first cannot stop the owner from another address.
 */
async function mayMail(email: string, request?: Request): Promise<boolean> {
  const address = (request && getIP(request, addressOptions())) || "unknown";
  const here = await hit(`signup-again:${normalise(email)}|${address}`, EMAIL_LIMITS.signUpAgain);
  return here.allowed && (await hit(`signup-again:${normalise(email)}`, EMAIL_LIMITS.signUpAgainAnywhere)).allowed;
}

/** Per-email limits. Runs before Better Auth's own code for these four paths. */
export const emailHook = createAuthMiddleware(async (ctx) => {
  const path = ctx.path;
  checkEnds(ctx);
  if (path === "/delete-user") return passwordForDelete(ctx);
  if (path !== "/sign-in/email" && path !== "/sign-up/email" && path !== "/request-password-reset" && path !== "/send-verification-email") {
    return;
  }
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
    if (!result.allowed) {
      throw new APIError(
        "TOO_MANY_REQUESTS",
        { message: "Too many requests. Please try again later." },
        { "X-Retry-After": String(result.retryAfter) },
      );
    }
  } else if (path === "/sign-up/email") {
    // A name or a picture of any size would be stored before anyone confirmed the email.
    const { name, image } = body as { name?: unknown; image?: unknown };
    if (image !== undefined || (typeof name === "string" && name.length > MAX_NAME)) {
      throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message: "That name is too long." });
    }
    // An account nobody ever confirmed belongs to nobody. The newest sign-up replaces it, with its own password, and
    // the older links stop working. Otherwise a stranger who signed up first would share the account.
    // Only for a sign-up that can work: Better Auth refuses the others, and a refused one must not delete anything.
    const { password } = body as { password?: unknown };
    const canWork =
      emailCanBeSent() &&
      typeof name === "string" &&
      typeof password === "string" &&
      password.length >= MIN_PASSWORD &&
      password.length <= MAX_PASSWORD;
    if (canWork) await forgetUnconfirmed(ctx.context.adapter, email);
  } else if (path === "/request-password-reset") {
    // Over the limit: answer exactly like success, and send nothing.
    const result = await hit(`forgot-email:${email}`, EMAIL_LIMITS.forgot);
    if (!result.allowed) return ctx.json(FORGOT_ANSWER);
  } else if (path === "/send-verification-email") {
    const address = (ctx.request && getIP(ctx.request, ctx.context.options)) || "unknown";
    const result = await hit(`resend-email:${email}|${address}`, EMAIL_LIMITS.resend);
    if (!result.allowed) return ctx.json({ status: true });
  }
  return { context: { body: { ...body, email } } };
});

// ---- Better Auth ----

/** All of the settings. A plain function of the pool, so a test can read them without a database. */
export function buildOptions(pool: Pool) {
  const google = socialKeys("google");
  const github = socialKeys("github");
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
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: verifyPassword },
      sendResetPassword: async ({ user, url }: { user: { name?: string | null; email: string }; url: string }) => {
        await sendEmail(resetMail(user, url));
      },
      onPasswordReset: async ({ user }: { user: { id: string; name?: string | null; email: string } }) => {
        // Other reset links that are still out stop working too.
        const { adapter } = await getAuth().$context;
        await adapter.deleteMany({ model: "verification", where: [{ field: "value", value: user.id }] });
        inBackground(sendEmail(passwordChangedMail(user)));
      },
      // With requireEmailVerification, signing up with an existing email looks like success. The owner is told.
      onExistingUserSignUp: async ({ user }: { user: { name?: string | null; email: string; emailVerified?: boolean } }, request?: Request) => {
        if (await mayMail(user.email, request)) {
          await sendEmail(triedToSignUpMail(user));
        }
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // The link only confirms the email. Logging in by it would log a browser into the account of whoever sent the link.
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }: { user: { name?: string | null; email: string }; url: string }, request?: Request) => {
        // Not awaited: waiting for the mail server would show that an unconfirmed account exists.
        // Signing up again and again with one email would send its owner a link each time, so these are counted too.
        const send = async () => {
          if (await mayMail(user.email, request)) {
            await sendEmail(verificationMail(user, url));
          }
        };
        inBackground(send());
      },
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
      expiresIn: 7 * 24 * 60 * 60,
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
  build: typeof buildOptions;
  pool: Pool;
  auth: Auth;
}

const STORE = Symbol.for("briefready.auth");
type Holder = { [STORE]?: Instance };
// In development a hot reload runs this file again. Keeping the instance on globalThis stops it opening a new pool each time.
const holder: Holder = isDevelopment() ? (globalThis as Holder) : {};

function signature(): string {
  return [databaseUrl(), authSecret(), authUrl(), socialKeys("google")?.clientId, socialKeys("github")?.clientId].join("|");
}

function instance(): Instance {
  if (!accountsReady()) throw new Error("Accounts are not set up.");
  const current = holder[STORE];
  const now = signature();
  if (current && current.signature === now && current.build === buildOptions) return current;
  void current?.pool.end().catch(() => {});

  const pool = new Pool({
    connectionString: databaseUrl(),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  // An idle connection dropped by the database must not crash the server.
  pool.on("error", () => console.error("[auth] A database connection was dropped."));
  const made: Instance = { signature: now, build: buildOptions, pool, auth: createAuth(pool) };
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
export async function getSessionUser(request: Request): Promise<{ id: string } | null> {
  if (!accountsReady()) return null;
  const session = await getAuth().api.getSession({
    headers: request.headers,
    // The database, not the cookie. And no write to the session row on every call.
    query: { disableCookieCache: true, disableRefresh: true },
  });
  return session?.user ? { id: session.user.id } : null;
}
