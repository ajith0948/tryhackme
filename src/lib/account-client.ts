/**
 * What the screen calls to log in and out, and to know who is logged in. Built on Better Auth's plain client (no
 * React), and loaded after the review page is ready (use-account.ts), so login does not slow that page down.
 * None of these functions throws: every answer is an AccountOutcome with a sentence ready to show.
 * See docs/ACCOUNTS.md.
 */
import { createAuthClient } from "better-auth/client";
import {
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
/** Where the link in an email ends. The link only confirms the email: the page says so, and nobody is logged in. */
export const EMAIL_DONE_PAGE = "/auth/done?from=email";
/** The same page in the small window. It closes itself there, and only there. */
const DONE_IN_WINDOW = "/auth/done?window=small";
const RESET_PAGE = "/reset-password";

const ok: AccountOutcome = { ok: true };

const WORDS: Record<AccountErrorCode, string> = {
  wrong_login: "That email and password don't match.",
  not_verified: "Open the link in your email first.",
  too_many: "Too many tries. Please wait a few minutes and try again.",
  weak_password: `Use ${MIN_PASSWORD} to ${MAX_PASSWORD} characters for the password.`,
  bad_email: "That email doesn't look right.",
  link_expired: "This link has expired. Ask for a new one.",
  log_in_again: "Please log in again, then try once more.",
  cancelled: "Sign-in was closed.",
  not_set_up: "Login is being set up. You can use BriefReady without it.",
  blocked: "Your browser blocked the small login window.",
  failed: "Something went wrong. Please try again.",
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
let client: ReturnType<typeof createAuthClient> | null = null;
function auth() {
  if (client) return client;
  (globalThis as Record<symbol, unknown>)[Symbol.for("better-auth:broadcast-channel")] = silentChannel;
  client = createAuthClient({ basePath: "/api/auth" });
  return client;
}

type ClientError = { status?: number; code?: string; message?: string } | null | undefined;

/** Turns what Better Auth says into one of our own codes. */
function fromError(error: ClientError): AccountOutcome {
  if (error?.status === 429) return fail("too_many");
  if (error?.status === 503) return fail("not_set_up");
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return fail("wrong_login");
    case "EMAIL_NOT_VERIFIED":
      return fail("not_verified");
    case "INVALID_EMAIL":
      return fail("bad_email");
    case "PASSWORD_TOO_SHORT":
    case "PASSWORD_TOO_LONG":
      return fail("weak_password");
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
      return fail("link_expired");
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

type Message = { kind: "signed-in" | "signed-out" | "confirmed" };

function tell(kind: Message["kind"]): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ kind } satisfies Message);
  channel.close();
}

/**
 * Called by /auth/done: tells the first tab that login worked, then closes the small window. A tab opened from an email
 * link must stay: browsers let a fresh tab close itself, and the person would never see that it worked.
 */
export function finishSignIn(smallWindow: boolean): void {
  tell("signed-in");
  if (smallWindow) window.close();
}

/**
 * Called by /auth/done when the link in the email confirmed the address. Tells the login card in the first tab, which
 * then asks for the password. It carries nothing but the word, never an email or a password.
 */
export function tellConfirmed(): void {
  tell("confirmed");
}

/** Calls onConfirmed when a tab opened from an email link says the address is confirmed. Returns a function that stops it. */
export function watchConfirmed(onConfirmed: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event: MessageEvent<Message>) => {
    if (event.data?.kind === "confirmed") onConfirmed();
  };
  return () => channel.close();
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
    const { data, isPending } = session.get();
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

  // Another window or tab logged in or out: ask again, from the database. A "confirmed" changes nobody's login, so it asks nothing.
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  if (channel) {
    channel.onmessage = (event: MessageEvent<Message>) => {
      if (event.data?.kind !== "confirmed") refresh();
    };
  }
  const stop = session.subscribe(report);
  return () => {
    stopped = true;
    stop();
    channel?.close();
  };
}

// ---- the actions ----

export function signIn(input: { email: string; password: string }): Promise<AccountOutcome> {
  return run(() => auth().signIn.email({ email: input.email.trim(), password: input.password }));
}

export function signUp(input: { name: string; email: string; password: string }): Promise<AccountOutcome> {
  if (input.password.length < MIN_PASSWORD || input.password.length > MAX_PASSWORD) {
    return Promise.resolve(fail("weak_password"));
  }
  const email = input.email.trim();
  // Better Auth wants a name. Someone who left it empty gets the first part of their email.
  // The server refuses a name over MAX_NAME, so a long one is cut here.
  const name = (input.name.trim() || email.split("@")[0] || "BriefReady user").slice(0, MAX_NAME);
  // The same answer whether the email is new or not. The link in the email ends at EMAIL_DONE_PAGE.
  return run(() => auth().signUp.email({ name, email, password: input.password, callbackURL: EMAIL_DONE_PAGE }));
}

export function requestReset(email: string): Promise<AccountOutcome> {
  return run(() => auth().requestPasswordReset({ email: email.trim(), redirectTo: RESET_PAGE }));
}

export function resetPassword(input: { token: string; password: string }): Promise<AccountOutcome> {
  if (input.password.length < MIN_PASSWORD || input.password.length > MAX_PASSWORD) {
    return Promise.resolve(fail("weak_password"));
  }
  return run(() => auth().resetPassword({ newPassword: input.password, token: input.token }));
}

export function resendVerification(email: string): Promise<AccountOutcome> {
  return run(() => auth().sendVerificationEmail({ email: email.trim(), callbackURL: EMAIL_DONE_PAGE }));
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
 * Opens the provider in a small window, so the chats of a guest are not lost by leaving the page.
 * The window must open in the same click, before any await, or the browser blocks it.
 * `sameTab` leaves this page instead: the screen asks the person first, because the chats in this tab are then lost.
 */
export async function signInWith(provider: SocialProvider, sameTab = false): Promise<AccountOutcome> {
  const small = sameTab ? null : openSmallWindow();
  // Blocked: nothing has left the page yet, so the chats are still here and the person can choose.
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
      // In the same tab (the window was blocked) a login that worked goes straight back to the app.
      callbackURL: small ? DONE_IN_WINDOW : "/",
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
