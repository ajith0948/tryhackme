"use client";

/** The login card: log in, sign up, forgot password, logged in, delete account. Words: docs/ACCOUNTS.md. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  deleteAccount,
  requestReset,
  resendVerification,
  signIn,
  signInWith,
  signOut,
  signUp,
  watchConfirmed,
} from "@/lib/account-client";
import { MAX_PASSWORD, MIN_PASSWORD, type Account, type LoginMethods } from "@/lib/account-types";
import {
  ErrorLine,
  PasswordField,
  linkClass,
  primaryClass,
  secondaryClass,
  SocialButton,
  TextField,
  useHeadingFocus,
  useSend,
  type Failure,
} from "./account-parts";
import { cn } from "@/lib/utils";

type View = "login" | "signup" | "sent" | "forgot" | "forgot_sent" | "delete";

export interface LoginCardProps {
  methods: LoginMethods;
  account: Account;
  /** Why the chats are not saved right now, or "" when they are. */
  saveProblem: string;
  /** Sends the last edit to the account. Log out waits for it. */
  saveNow(): Promise<void>;
  onStart(): void;
}

export function LoginCard({ methods, account, saveProblem, saveNow, onStart }: LoginCardProps) {
  const { user, loading } = account;
  const anyOn = methods.email || methods.google || methods.github;
  const [view, setView] = useState<View>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [note, setNote] = useState<string | null>(null);
  // Google or GitHub: the small window is open and nothing is busy on this side yet. Says so, so the card does not look stuck.
  const [waiting, setWaiting] = useState(false);
  // Which social button was pressed, so a blocked window can offer the same tab for that one.
  const [provider, setProvider] = useState<"google" | "github" | null>(null);
  // An email was confirmed in another tab. Only a word comes across, so this says it may not be ours.
  const [confirmed, setConfirmed] = useState(false);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const { busy, error, setError, send } = useSend();

  // Someone logged in or out, here or in another tab: the next person must not find what the last one typed.
  const [person, setPerson] = useState(user?.id ?? null);
  if (person !== (user?.id ?? null)) {
    setPerson(user?.id ?? null);
    setView("login");
    setName("");
    setEmail("");
    setPassword("");
    setDeletePassword("");
    setNote(null);
    setConfirmed(false);
    setError(null);
  }

  // Logged in shows the account screen (or its delete screen). Logged out never shows delete.
  const screen = !anyOn
    ? "off"
    : loading
      ? "loading"
      : user
        ? view === "delete"
          ? "delete"
          : "account"
        : view === "delete"
          ? "login"
          : view;
  const headingRef = useHeadingFocus<HTMLHeadingElement>(screen);

  // The link in the email was opened in another tab and confirmed an address. Log in here with the password. Only the
  // "check your email" view and an unconfirmed login listen. The message does not say which email, so it may not be ours.
  const listening = screen === "sent" || (screen === "login" && error?.code === "not_verified");
  useEffect(() => {
    if (!listening) return;
    return watchConfirmed(() => {
      setView("login");
      setError(null);
      setConfirmed(true);
    });
  }, [listening, setError]);

  // "Send it again" goes away with the error it belongs to, so put focus on the answer instead.
  useEffect(() => {
    if (note && document.activeElement === document.body) noteRef.current?.focus();
  }, [note]);

  // Without email login there is no form and no sign-up tab, only the social buttons.
  const showTabs = methods.email && (screen === "login" || screen === "signup");
  const signingUp = methods.email && screen === "signup";

  function go(next: View) {
    setView(next);
    setError(null);
    setNote(null);
    setConfirmed(false);
    setPassword("");
    setDeletePassword("");
  }

  function submitLogin(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    void send(() => signIn({ email, password }), () => setPassword(""));
  }

  function submitSignUp(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    // Checked here too, so the person sees the rule before a round trip.
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    void send(
      () => signUp({ name, email, password }),
      () => {
        setPassword("");
        setView("sent");
      },
    );
  }

  function submitForgot(e: FormEvent) {
    e.preventDefault();
    void send(() => requestReset(email), () => setView("forgot_sent"));
  }

  function resend() {
    setNote(null);
    // Said the same way whether or not a link was really sent, so nobody learns which emails have accounts.
    void send(() => resendVerification(email), () => setNote(`If ${email} still needs a link, it is on its way. Look in spam too.`));
  }

  function submitDelete(e: FormEvent) {
    e.preventDefault();
    const input = user?.hasPassword ? { password: deletePassword } : {};
    void send(
      () => deleteAccount(input),
      () => {
        setDeletePassword("");
        setView("login");
      },
    );
  }

  function logOut() {
    void send(
      async () => {
        await saveNow();
        return signOut();
      },
      () => setView("login"),
    );
  }

  async function startSocial(next: "google" | "github", sameTab = false) {
    setProvider(next);
    setWaiting(!sameTab);
    await send(() => signInWith(next, sameTab), () => undefined);
    setWaiting(false);
  }

  const socialOn = methods.google || methods.github;

  // The browser blocked the small window: the page did not leave, so the chats are still here. Offer the same tab, with its cost.
  const blockedHelp =
    error?.code === "blocked" && provider ? (
      <>
        <p className="text-sm text-muted-foreground">
          Allow small windows for this site and try again, or go on in this tab. That clears the chats in this tab.
        </p>
        <button type="button" className={secondaryClass} onClick={() => startSocial(provider, true)}>
          Go on in this tab
        </button>
      </>
    ) : null;

  return (
    <div className="rounded-2xl border bg-white p-6 shadow-panel">
      {screen === "off" ? (
        <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
          Login is being set up. You can use BriefReady without it.
        </h2>
      ) : null}

      {/* A moment at most. As tall as the log in form, so the page below does not jump. */}
      {screen === "loading" ? <div aria-hidden="true" className="h-[34rem] rounded-xl bg-muted" /> : null}

      {showTabs ? (
        <div role="group" aria-label="Log in or sign up" className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          <TabButton active={screen === "login"} onClick={() => go("login")}>
            Log in
          </TabButton>
          <TabButton active={screen === "signup"} onClick={() => go("signup")}>
            Sign up
          </TabButton>
        </div>
      ) : null}

      {screen === "login" || screen === "signup" ? (
        <>
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            {signingUp
              ? "Save your chats and pick them up on any device."
              : confirmed
                ? "Log in with your password."
                : "Welcome back. Your chats are waiting."}
          </h2>

          {socialOn ? (
            <div className="mt-5 flex flex-col gap-3">
              {methods.google ? <SocialButton provider="google" disabled={busy} onClick={() => startSocial("google")} /> : null}
              {methods.github ? <SocialButton provider="github" disabled={busy} onClick={() => startSocial("github")} /> : null}
              {waiting ? (
                <p role="status" className="text-sm text-muted-foreground">
                  Go on in the small window that just opened.
                </p>
              ) : null}
            </div>
          ) : null}

          {methods.email && socialOn ? (
            <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground">
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              or with your email
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </div>
          ) : null}

          {methods.email ? (
            <form onSubmit={signingUp ? submitSignUp : submitLogin} className={cn("flex flex-col gap-4", !socialOn && "mt-5")}>
              {signingUp ? <TextField label="Name" autoComplete="name" value={name} onChange={setName} /> : null}
              <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
              <PasswordField
                label="Password"
                autoComplete={signingUp ? "new-password" : "current-password"}
                value={password}
                onChange={setPassword}
                hint={signingUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
              />
              {signingUp ? null : (
                <div className="-mt-2 flex justify-end">
                  <button type="button" className={linkClass} onClick={() => go("forgot")}>
                    Forgot password?
                  </button>
                </div>
              )}
              <ErrorLine outcome={error}>
                {error?.code === "not_verified" ? (
                  <button type="button" className={secondaryClass} aria-disabled={busy} onClick={resend}>
                    Send it again
                  </button>
                ) : null}
                {blockedHelp}
              </ErrorLine>
              {note || confirmed ? (
                <p ref={noteRef} tabIndex={-1} role="status" className="text-sm text-muted-foreground outline-none">
                  {note ?? "An email was confirmed in another tab. If it was yours, log in with your password."}
                </p>
              ) : null}
              <button type="submit" aria-disabled={busy} className={primaryClass}>
                {signingUp ? (busy && !waiting ? "Creating your account…" : "Sign up") : busy && !waiting ? "Logging in…" : "Log in"}
              </button>
            </form>
          ) : (
            <ErrorLine outcome={error}>{blockedHelp}</ErrorLine>
          )}
        </>
      ) : null}

      {screen === "sent" ? (
        <>
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            Check your email
          </h2>
          <p className={cn(bodyClass, "break-words")}>
            Open the email we send to {email} to finish. We send only a few an hour to one address, so if nothing comes, try
            again in an hour.
          </p>
          <div className="mt-5 flex flex-col gap-3">
            <ErrorLine outcome={error} />
            {note ? <p role="status" className="text-sm text-muted-foreground">{note}</p> : null}
            <button type="button" aria-disabled={busy} onClick={resend} className={primaryClass}>
              {busy ? "Sending…" : "Send it again"}
            </button>
            {/* The email opens in its own tab. When it confirms the address, this card hears of it and asks for the password. */}
            <p className="text-sm text-muted-foreground">After you open it, come back here and log in.</p>
            <button type="button" className={linkClass} onClick={() => go("login")}>
              Back to log in
            </button>
          </div>
        </>
      ) : null}

      {screen === "forgot" ? (
        <>
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            Forgot your password?
          </h2>
          <p className={bodyClass}>Type your email and we&apos;ll send you a link to set a new one.</p>
          <form onSubmit={submitForgot} className="mt-5 flex flex-col gap-4">
            <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
            <ErrorLine outcome={error} />
            <button type="submit" aria-disabled={busy} className={primaryClass}>
              {busy ? "Sending…" : "Send the link"}
            </button>
            <button type="button" className={linkClass} onClick={() => go("login")}>
              Back to log in
            </button>
          </form>
        </>
      ) : null}

      {screen === "forgot_sent" ? (
        <>
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            Check your email
          </h2>
          <p className={cn(bodyClass, "break-words")}>
            If {email} has an account, a link is on its way. It works for 30 minutes.
          </p>
          <button type="button" className={cn(linkClass, "mt-5")} onClick={() => go("login")}>
            Back to log in
          </button>
        </>
      ) : null}

      {screen === "account" && user ? (
        <>
          <h2 ref={headingRef} tabIndex={-1} className={cn(titleClass, "break-words")}>
            {user.name}
          </h2>
          <p className={cn(bodyClass, "break-words")}>{user.email}</p>
          <p className={bodyClass}>{saveProblem || "Your chats are saved to this account."}</p>
          <div className="mt-5 flex flex-col gap-3">
            <ErrorLine outcome={error} />
            <button type="button" className={primaryClass} onClick={onStart}>
              Go to my chats
            </button>
            <button type="button" aria-disabled={busy} className={secondaryClass} onClick={logOut}>
              {busy ? "Logging out…" : "Log out"}
            </button>
            <button type="button" className={linkClass} onClick={() => go("delete")}>
              Delete account
            </button>
          </div>
        </>
      ) : null}

      {screen === "delete" && user ? (
        <form onSubmit={submitDelete}>
          <h2 ref={headingRef} tabIndex={-1} className={titleClass}>
            Delete account
          </h2>
          <p className={bodyClass}>This deletes your account and every saved chat. It can&apos;t be undone.</p>
          <div className="mt-5 flex flex-col gap-4">
            {user.hasPassword ? (
              <PasswordField label="Password" autoComplete="current-password" value={deletePassword} onChange={setDeletePassword} />
            ) : null}
            <ErrorLine outcome={error} />
            <button
              type="submit"
              aria-disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-destructive px-4 text-sm font-bold text-white outline-none transition-colors hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-60"
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
            <button type="button" className={secondaryClass} onClick={() => go("login")}>
              Keep my account
            </button>
          </div>
        </form>
      ) : null}

      <p className="mt-6 border-t pt-4 text-sm text-muted-foreground">
        No account needed to review a message. If you log in, your chats are saved, encrypted, and you can delete them
        any time.
      </p>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick(): void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-lg text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-white text-ink shadow-sm" : "text-muted-foreground hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

const titleClass = "text-lg font-semibold leading-snug text-ink outline-none";
const bodyClass = "mt-2 text-sm leading-relaxed text-muted-foreground";

/** The plain message for a password that is too short or too long, or null when it is fine. */
function passwordProblem(password: string): Failure | null {
  if (password.length < MIN_PASSWORD) {
    return { ok: false, code: "weak_password", message: `Your password needs at least ${MIN_PASSWORD} characters.` };
  }
  if (password.length > MAX_PASSWORD) {
    return { ok: false, code: "weak_password", message: `Your password can be at most ${MAX_PASSWORD} characters.` };
  }
  return null;
}
