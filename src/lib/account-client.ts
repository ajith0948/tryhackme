/**
 * What the screen calls to log in and out, and to know who is logged in. Built on Better Auth's plain client (no
 * React), and loaded after the review page is ready (use-account.ts), so login does not slow that page down.
 * None of these functions throws: every answer is an AccountOutcome with a sentence ready to show.
 * See docs/ACCOUNTS.md.
 */
import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import {
  CODE_LENGTH,
  MAX_NAME,
  MAX_PASSWORD,
  MIN_PASSWORD,
  type Account,
  type AccountErrorCode,
  type AccountOutcome,
  type SocialProvider,
} from "@/lib/account-types";

const CHANNEL = "briefready-account";
/** Where a failed Google or GitHub login sends the person back to. */
const DONE_PAGE = "/auth/done";
/** The same page in the small window. It closes itself there, and only there. */
const DONE_IN_WINDOW = "/auth/done?window=small";
/** Where a login by Google or GitHub in the same tab ends. */
const HOME_PAGE = "/";

const ok: AccountOutcome = { ok: true };

const WORDS: Record<AccountErrorCode, string> = {
  wrong_login: "That email and password don't match.",
  not_verified: "Confirm your email first. We sent you a new code.",
  too_many: "Too many tries. Please wait a few minutes and try again.",
  weak_password: `Use ${MIN_PASSWORD} to ${MAX_PASSWORD} characters for the password.`,
  bad_email: "That email doesn't look right.",
  not_registered: "This email isn't registered. Please sign up first.",
  email_taken: "This email already has an account. Please log in.",
  wrong_code: "That code isn't right. Check the email and try again.",
  code_expired: "That code no longer works. Press Send a new code.",
  log_in_again: "Please log in again, then try once more.",
  cancelled: "Sign-in was closed.",
  not_set_up: "Login is not switched on yet.",
  blocked: "Your browser blocked the small login window.",
  failed: "Something went wrong. Please try again.",
  robot_check: "Please finish the security check, then try again.",
};

function fail(code: AccountErrorCode, message: string = WORDS[code]): AccountOutcome {
  return { ok: false, code, message };
}

/**
 * Better Auth tells other tabs about a log out through localStorage, and this project uses no localStorage. Our own
 * BroadcastChannel (below) does that job, so its channel is replaced with one that does nothing.
 */
const silentChannel = { post() {}, subscribe: () => () => {}, setup: () => () => {} };

// Created on first use: nothing here should run when the file is only imported.
const makeClient = () => createAuthClient({ basePath: "/api/auth", plugins: [emailOTPClient()] });
let client: ReturnType<typeof makeClient> | null = null;
function auth() {
  if (client) return client;
  (globalThis as Record<symbol, unknown>)[Symbol.for("better-auth:broadcast-channel")] = silentChannel;
  client = makeClient();
  return client;
}

type ClientError = { status?: number; code?: string; message?: string } | null | undefined;

/** Turns what Better Auth says into one of our own codes. */
function fromError(error: ClientError): AccountOutcome {
  if (error?.status === 429) return fail("too_many");
  if (error?.status === 503) return fail("not_set_up");
  switch (error?.code) {
    // The security check is missing, or its answer was refused or already used.
    case "MISSING_RESPONSE":
    case "VERIFICATION_FAILED":
      return fail("robot_check");
    case "INVALID_EMAIL_OR_PASSWORD":
      return fail("wrong_login");
    case "EMAIL_NOT_VERIFIED":
      return fail("not_verified");
    case "INVALID_EMAIL":
      return fail("bad_email");
    case "PASSWORD_TOO_SHORT":
    case "PASSWORD_TOO_LONG":
      return fail("weak_password");
    case "EMAIL_NOT_REGISTERED":
      return fail("not_registered");
    case "EMAIL_TAKEN":
      return fail("email_taken");
    case "INVALID_OTP":
      return fail("wrong_code");
    case "OTP_EXPIRED":
    case "TOO_MANY_ATTEMPTS":
      return fail("code_expired");
    case "INVALID_PASSWORD":
      return fail("wrong_login", "That password doesn't match.");
    case "SESSION_EXPIRED":
    case "SESSION_NOT_FRESH":
      return fail("log_in_again");
    case "PROVIDER_NOT_FOUND":
      return fail("not_set_up");
    default:
      return fail("failed");
  }
}

/** Runs one call to Better Auth and turns the answer, or a network failure, into an outcome. */
async function run(call: () => Promise<{ error?: ClientError }>): Promise<AccountOutcome> {
  try {
    const { error } = await call();
    return error ? fromError(error) : ok;
  } catch {
    return fail("failed");
  }
}

// ---- telling the other windows and tabs ----

type Message = { kind: "signed-in" | "signed-out" };

function tell(kind: Message["kind"]): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ kind } satisfies Message);
  channel.close();
}

/** Called by /auth/done: tells the first tab that login worked, then closes the small window. */
export function finishSignIn(smallWindow: boolean): void {
  tell("signed-in");
  if (smallWindow) window.close();
}

// ---- who is logged in ----

/**
 * Says who is logged in: now, and again whenever it changes. Returns a function that stops it. Start it once for the
 * whole app (use-account.ts does): each start asks the server.
 */
export function watchAccount(onChange: (account: Account) => void): () => void {
  const session = auth().useSession;
  // Better Auth says "pending" again on every check while nobody is logged in. The button must not flicker.
  let answered = false;
  let last = "";
  let stopped = false;
  /** Whether this person has a password decides if "Delete account" asks for one. */
  let password: { id: string; has: boolean } | null = null;

  const refresh = () => void session.get().refetch({ query: { disableCookieCache: true } });

  async function askPassword(id: string) {
    // Until it is known, or if it cannot be read: assume a password. The server asks for it anyway.
    password = { id, has: true };
    try {
      const { data } = await auth().listAccounts();
      if (!data || stopped || password?.id !== id) return;
      password = { id, has: data.some((account) => account.providerId === "credential") };
      report();
    } catch {
      // Still "assume a password".
    }
  }

  function report() {
    const { data, isPending, error } = session.get();
    // A failed request (network, server error) says nothing about who is logged in: keep the last known person.
    // Only the server saying "nobody" (an answer with no user, or 401) logs the screen out.
    if (error && error.status !== 401) return;
    if (!isPending) answered = true;
    const found = data?.user;
    if (!found) password = null;
    else if (password?.id !== found.id) void askPassword(found.id);
    const user = found
      ? { id: found.id, name: found.name, email: found.email, hasPassword: password?.has ?? true }
      : null;
    const loading = !user && !answered;
    const now = JSON.stringify([user, loading]);
    if (now === last) return;
    last = now;
    onChange({ user, loading, refresh });
  }

  // Another window or tab logged in or out: ask again, from the database.
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  if (channel) channel.onmessage = refresh;
  const stop = session.subscribe(report);
  return () => {
    stopped = true;
    stop();
    channel?.close();
  };
}

// ---- the actions ----

const onlyDigits = (text: string) => text.replace(/\D/g, "");

/** Runs a call that logs the person in, and tells the other tabs when it worked. */
async function loggingIn(call: () => Promise<{ error?: ClientError }>): Promise<AccountOutcome> {
  const outcome = await run(call);
  if (outcome.ok) tell("signed-in");
  return outcome;
}

/** Password right and email confirmed: logged in. "not_verified": password right, a new code was just emailed. */
export function signIn(input: { email: string; password: string }): Promise<AccountOutcome> {
  return loggingIn(() => auth().signIn.email({ email: input.email.trim(), password: input.password }));
}

/** The security check's answer goes in its own header. No answer, no header. */
const robotOptions = (robotToken?: string) =>
  robotToken ? { fetchOptions: { headers: { "x-captcha-response": robotToken } } } : {};

/** ok = a 6-digit code was emailed. robotToken is the security check's answer, when the site has one. */
export function signUp(input: {
  name: string;
  email: string;
  password: string;
  robotToken?: string;
}): Promise<AccountOutcome> {
  if (input.password.length < MIN_PASSWORD || input.password.length > MAX_PASSWORD) {
    return Promise.resolve(fail("weak_password"));
  }
  const email = input.email.trim();
  // Better Auth wants a name. Someone who left it empty gets the first part of their email.
  // The server refuses a name over MAX_NAME, so a long one is cut here.
  const name = (input.name.trim() || email.split("@")[0] || "BriefReady user").slice(0, MAX_NAME);
  return run(() => auth().signUp.email({ name, email, password: input.password, ...robotOptions(input.robotToken) }));
}

/** ok = the email is confirmed AND the person is logged in. The password is sent too: the server checks it first. */
export function confirmEmail(input: { email: string; code: string; password: string }): Promise<AccountOutcome> {
  const otp = onlyDigits(input.code);
  if (otp.length !== CODE_LENGTH) return Promise.resolve(fail("wrong_code"));
  return loggingIn(() =>
    auth().$fetch("/email-otp/verify-email", {
      method: "POST",
      body: { email: input.email.trim(), otp, password: input.password },
    }),
  );
}

/** ok = a new sign-up code was emailed. */
export function resendCode(email: string): Promise<AccountOutcome> {
  return run(() => auth().emailOtp.sendVerificationOtp({ email: email.trim(), type: "email-verification" }));
}

/** ok = a code was emailed. "not_registered" for an email nobody signed up with. */
export function requestReset(email: string, robotToken?: string): Promise<AccountOutcome> {
  return run(() => auth().emailOtp.requestPasswordReset({ email: email.trim(), ...robotOptions(robotToken) }));
}

/** ok = the password changed AND the person is logged in with it. */
export async function resetPassword(input: { email: string; code: string; password: string }): Promise<AccountOutcome> {
  if (input.password.length < MIN_PASSWORD || input.password.length > MAX_PASSWORD) return fail("weak_password");
  const otp = onlyDigits(input.code);
  if (otp.length !== CODE_LENGTH) return fail("wrong_code");
  const email = input.email.trim();
  const changed = await run(() => auth().emailOtp.resetPassword({ email, otp, password: input.password }));
  if (!changed.ok) return changed;
  return loggingIn(() => auth().signIn.email({ email, password: input.password }));
}

export async function signOut(): Promise<AccountOutcome> {
  const outcome = await run(() => auth().signOut());
  if (outcome.ok) tell("signed-out");
  return outcome;
}

export async function deleteAccount(input: { password?: string }): Promise<AccountOutcome> {
  const outcome = await run(() => auth().deleteUser(input.password ? { password: input.password } : {}));
  if (outcome.ok) tell("signed-out");
  return outcome;
}

// ---- Google and GitHub ----

const PROVIDER_NAME: Record<SocialProvider, string> = { google: "Google", github: "GitHub" };
const POPUP_NAME = "briefready-sign-in";
const GRACE_MS = 1_200;

function openSmallWindow(): Window | null {
  const width = 480;
  const height = 680;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  return window.open("", POPUP_NAME, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
}

async function signedIn(): Promise<boolean> {
  try {
    const { data } = await auth().getSession({ query: { disableCookieCache: true } });
    return Boolean(data?.user);
  } catch {
    return false;
  }
}

/**
 * Opens the provider in a small window, so the login page stays where it is.
 * The window must open in the same click, before any await, or the browser blocks it.
 * `sameTab` leaves this page instead and ends at the home page.
 */
export async function signInWith(provider: SocialProvider, sameTab = false): Promise<AccountOutcome> {
  const small = sameTab ? null : openSmallWindow();
  // Blocked: nothing has left the page yet, so the person can choose.
  if (!small && !sameTab) return fail("blocked");
  const name = PROVIDER_NAME[provider];
  // The channel is opened before the window is sent away, so the answer cannot be missed.
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  let heard = false;
  if (channel) {
    channel.onmessage = (event: MessageEvent<Message>) => {
      if (event.data?.kind === "signed-in") heard = true;
    };
  }

  try {
    const { data, error } = await auth().signIn.social({
      provider,
      // In the same tab (the window was blocked) a login that worked ends at the home page, like every login.
      callbackURL: small ? DONE_IN_WINDOW : HOME_PAGE,
      errorCallbackURL: small ? DONE_IN_WINDOW : DONE_PAGE,
      // We send the window to the address ourselves.
      disableRedirect: !!small,
    });
    if (error) {
      small?.close();
      channel?.close();
      return fromError(error);
    }
    if (!small) {
      // The browser blocked the small window: this page is being sent to the provider instead.
      channel?.close();
      return ok;
    }
    if (!data?.url) {
      small.close();
      channel?.close();
      return fail("failed");
    }
    small.location.href = data.url;
  } catch {
    small?.close();
    channel?.close();
    return fail("failed");
  }

  // Wait for /auth/done to speak, or for the window to be closed.
  return new Promise<AccountOutcome>((resolve) => {
    const finish = (outcome: AccountOutcome) => {
      clearInterval(timer);
      channel?.close();
      resolve(outcome);
    };
    const timer = setInterval(() => {
      if (heard) return finish(ok);
      if (!small.closed) return;
      clearInterval(timer);
      // Closed. The message may still be on its way, and some providers make `closed` read true early,
      // so the server decides.
      setTimeout(async () => {
        if (heard || (await signedIn())) return finish(ok);
        finish(fail("cancelled", `${name} sign-in was closed.`));
      }, GRACE_MS);
    }, 400);
  });
}
