/** The types the server half and the screen half of accounts share. See docs/ACCOUNTS.md. */

/** Which ways to log in are switched on. All false when the keys are missing: the site is then guest-only. */
export interface LoginMethods {
  email: boolean;
  google: boolean;
  github: boolean;
  /** The public key of the robot check on sign-up and "forgot password". null = no box. */
  turnstileSiteKey: string | null;
}

export interface AccountUser {
  id: string;
  name: string;
  email: string;
  /** false for someone who only uses Google or GitHub. They delete their account without typing a password. */
  hasPassword: boolean;
}

/** What the whole app knows about who is logged in. */
export interface Account {
  user: AccountUser | null;
  /** True until the first answer. Later checks (coming back to the tab) do not turn it on again. */
  loading: boolean;
  /** Asks the server again, from the database. For when a save was refused because the login is gone. */
  refresh(): void;
}

export type AccountErrorCode =
  | "wrong_login"
  | "not_verified"
  | "too_many"
  | "weak_password"
  | "bad_email"
  | "not_registered"
  | "email_taken"
  | "wrong_code"
  | "code_expired"
  | "log_in_again"
  | "cancelled"
  | "not_set_up"
  | "blocked"
  | "robot_check"
  | "failed";

/** `message` is one plain sentence, ready to show. Nothing in account-client ever throws. */
export type AccountOutcome = { ok: true } | { ok: false; code: AccountErrorCode; message: string };

export type SocialProvider = "google" | "github";

/** How many digits the emailed code has. */
export const CODE_LENGTH = 6;
export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 128;
/** The longest name sign-up takes. The screen cuts to it, and the server refuses more. */
export const MAX_NAME = 100;

/**
 * The shared demo account, so judges and visitors can try a logged-in BriefReady without an email code. Its login is
 * shown on the site on purpose. It cannot be deleted and its password cannot be reset (auth.ts), and it keeps only its
 * newest MAX_CHATS chats (chat-store.ts). Made by `npm run demo:setup`.
 */
export const DEMO_ACCOUNT = { name: "Demo", email: "demo@example.com", password: "briefready-demo" } as const;

export const isDemoEmail = (email: string | null | undefined): boolean =>
  typeof email === "string" && email.trim().toLowerCase() === DEMO_ACCOUNT.email;
