"use client";

/** The login card: log in, sign up with a code, forgot password with a code. Words: docs/ACCOUNTS.md. */
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { confirmEmail, requestReset, resendCode, resetPassword, signIn, signInWith, signUp } from "@/lib/account-client";
import { CODE_LENGTH, MAX_PASSWORD, MIN_PASSWORD, type LoginMethods, type SocialProvider } from "@/lib/account-types";
import { useAccount } from "@/lib/use-account";
import {
  ErrorLine,
  Field,
  PasswordField,
  TextField,
  linkClass,
  primaryClass,
  secondaryClass,
  SocialButton,
  useHeadingFocus,
  useSend,
  type Failure,
} from "./account-parts";
import { cn } from "@/lib/utils";
import { Turnstile } from "./turnstile";

export type AuthView = "login" | "signup" | "code" | "forgot" | "reset";

export interface LoginCardProps {
  methods: LoginMethods;
  /** The view this page starts on: /login or /signup. */
  initialView: "login" | "signup";
}

/** Seconds to wait before a new code can be asked for. */
const RESEND_WAIT = 30;

const ROBOT_MISSING: Failure = {
  ok: false,
  code: "robot_check",
  message: "Please finish the security check, then try again.",
};

export function LoginCard({ methods, initialView }: LoginCardProps) {
  const anyOn = methods.email || methods.google || methods.github;
  const socialOn = methods.google || methods.github;
  const [view, setView] = useState<AuthView>(initialView);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  // Google or GitHub: the small window is open and nothing is busy on this side yet. Says so, so the card does not look stuck.
  const [waiting, setWaiting] = useState(false);
  // Which social button was pressed, so a blocked window can offer the same tab for that one.
  const [provider, setProvider] = useState<SocialProvider | null>(null);
  // The security check (only when the site has a key): its answer, which box is on screen, and whether it failed to load.
  const [robotToken, setRobotToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [robotFailed, setRobotFailed] = useState(false);
  const siteKey = methods.turnstileSiteKey;
  // A check answer works once: the box starts over after each request, good or bad.
  const spent = () => setRound((r) => r + 1);
  function takeRobotToken(token: string | null) {
    setRobotToken(token);
    // Cloudflare tries again by itself after a failure. Once it works, the "could not load" line goes away.
    if (token) setRobotFailed(false);
  }
  const noteRef = useRef<HTMLParagraphElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const { busy, error, setError, send } = useSend();
  const screen: AuthView | "off" = !anyOn ? "off" : view;
  const headingRef = useHeadingFocus<HTMLHeadingElement>(screen);

  // Logged in (here, in the small window, or in another tab): the home page is next, with its "Open the app" button.
  const account = useAccount(true);
  const loggedIn = account.user !== null;
  useEffect(() => {
    if (loggedIn) window.location.assign("/");
  }, [loggedIn]);

  // The code box takes focus when it appears, after the heading has been focused.
  useEffect(() => {
    if (screen === "code" || screen === "reset") codeRef.current?.focus();
  }, [screen]);

  // The wait before "Send a new code" counts down once a second.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  // "Send it again" and the like go away with the answer they belong to, so put focus on the note instead.
  useEffect(() => {
    if (note && document.activeElement === document.body) noteRef.current?.focus();
  }, [note]);

  function go(next: AuthView) {
    setView(next);
    setError(null);
    setNote(null);
    setPassword("");
    setNewPassword("");
    setCode("");
    setRobotToken(null);
  }

  function submitLogin(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    setCode("");
    void send(
      async () => {
        const outcome = await signIn({ email, password });
        // A right password for an unconfirmed email: a new code was just sent, so the code box is next.
        if (!outcome.ok && outcome.code === "not_verified") {
          setWait(RESEND_WAIT);
          setView("code");
        }
        return outcome;
      },
      () => undefined,
    );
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
    if (siteKey && !robotToken) {
      setError(ROBOT_MISSING);
      return;
    }
    void send(
      () => signUp({ name, email, password, robotToken: robotToken ?? undefined }).finally(spent),
      () => {
        setCode("");
        setWait(RESEND_WAIT);
        setView("code");
      },
    );
  }

  function submitCode(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    void send(
      () => confirmEmail({ email, code, password }),
      () => undefined,
    );
  }

  function submitForgot(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    if (siteKey && !robotToken) {
      setError(ROBOT_MISSING);
      return;
    }
    void send(
      () => requestReset(email, robotToken ?? undefined).finally(spent),
      () => {
        setCode("");
        setWait(RESEND_WAIT);
        setView("reset");
      },
    );
  }

  function submitReset(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    const problem = passwordProblem(newPassword);
    if (problem) {
      setError(problem);
      return;
    }
    void send(
      () => resetPassword({ email, code, password: newPassword }),
      () => undefined,
    );
  }

  // Asks for a new code. Used by the sign-up view and by the reset view, which send different codes.
  function askNewCode() {
    if (wait > 0 || busy) return;
    setNote(null);
    const reset = view === "reset";
    if (reset && siteKey && !robotToken) {
      setError(ROBOT_MISSING);
      return;
    }
    const ask = reset ? requestReset(email, robotToken ?? undefined).finally(spent) : resendCode(email);
    void send(
      () => ask,
      () => {
        setCode("");
        setWait(RESEND_WAIT);
        setNote("We sent a new code. Look in spam too.");
      },
    );
  }

  async function startSocial(next: SocialProvider, sameTab = false) {
    setProvider(next);
    setWaiting(!sameTab);
    await send(() => signInWith(next, sameTab), () => undefined);
    setWaiting(false);
  }

  // The browser blocked the small window: the page did not leave. Offer the same tab.
  const blockedHelp =
    error?.code === "blocked" && provider ? (
      <>
        <p className="text-sm text-muted-foreground">
          Allow small windows for this site and try again, or go on in this tab.
        </p>
        <button type="button" className={secondaryClass} onClick={() => startSocial(provider, true)}>
          Go on in this tab
        </button>
      </>
    ) : null;

  const socialBlock = socialOn ? (
    <div className="flex flex-col gap-3">
      {methods.google ? <SocialButton provider="google" disabled={busy} onClick={() => startSocial("google")} /> : null}
      {methods.github ? <SocialButton provider="github" disabled={busy} onClick={() => startSocial("github")} /> : null}
      {waiting ? (
        <p role="status" className="text-sm text-muted-foreground">
          Go on in the small window that just opened.
        </p>
      ) : null}
    </div>
  ) : null;

  const divider =
    methods.email && socialOn ? (
      <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        or
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>
    ) : null;

  const waitLabel = wait > 0 ? `Send a new code in ${wait} seconds` : "Send a new code";

  // Only where an email goes to any address typed: sign up, forgot password, and a new code for the reset.
  const robotBox = siteKey ? (
    <div className="flex flex-col gap-2">
      <Turnstile siteKey={siteKey} round={round} onToken={takeRobotToken} onFail={() => setRobotFailed(true)} />
      {robotFailed ? (
        <p role="status" className="text-sm text-muted-foreground">
          The security check could not load. Turn off your ad blocker for this site and reload the page.
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <section aria-label="Your account" className="rounded-xl bg-card p-6 shadow-panel sm:p-8">
      {screen === "off" ? (
        <>
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Login is not switched on yet.
          </h1>
          <p className={bodyClass}>Please try again later.</p>
        </>
      ) : null}

      {screen === "login" || screen === "signup" ? (
        <>
          <TabRow view={screen} onChange={go} />
          <h1 ref={headingRef} tabIndex={-1} className={cn(titleClass, "mt-6")}>
            {screen === "signup" ? "Create your account" : "Log in to BriefReady"}
          </h1>

          {socialBlock ? <div className="mt-5">{socialBlock}</div> : null}
          {divider}

          {methods.email ? (
            <form
              onSubmit={screen === "signup" ? submitSignUp : submitLogin}
              className={cn("flex flex-col gap-4", !socialBlock && "mt-5")}
            >
              {screen === "signup" ? <TextField label="Username" autoComplete="name" value={name} onChange={setName} /> : null}
              <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
              <PasswordField
                label="Password"
                autoComplete={screen === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={setPassword}
                hint={screen === "signup" ? `At least ${MIN_PASSWORD} characters.` : undefined}
              />
              {screen === "login" ? (
                <div className="-mt-2 flex justify-end">
                  <button type="button" className={linkClass} onClick={() => go("forgot")}>
                    Forgot password?
                  </button>
                </div>
              ) : null}
              {screen === "signup" ? robotBox : null}
              <ErrorLine outcome={error}>{blockedHelp}</ErrorLine>
              <button type="submit" aria-disabled={busy} className={primaryClass}>
                {screen === "signup"
                  ? busy && !waiting
                    ? "Creating your account…"
                    : "Sign up"
                  : busy && !waiting
                    ? "Logging in…"
                    : "Log in"}
              </button>
            </form>
          ) : (
            <ErrorLine outcome={error}>{blockedHelp}</ErrorLine>
          )}

          <p className="mt-6 border-t pt-4 text-sm text-muted-foreground">
            {screen === "signup" ? (
              <>
                Already have an account?{" "}
                <button type="button" className={linkInlineClass} onClick={() => go("login")}>
                  Log in
                </button>
              </>
            ) : (
              <>
                New here?{" "}
                <button type="button" className={linkInlineClass} onClick={() => go("signup")}>
                  Sign up
                </button>
              </>
            )}
          </p>
        </>
      ) : null}

      {screen === "code" ? (
        <form onSubmit={submitCode} className="flex flex-col gap-5">
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Check your email
          </h1>
          <p className={cn(bodyClass, "break-words")}>
            We sent a {CODE_LENGTH}-digit code to <strong className="text-ink">{email}</strong>. It works for 10 minutes. Look
            in spam too.
          </p>
          <CodeField inputRef={codeRef} value={code} onChange={setCode} />
          <ErrorLine outcome={error} />
          {note ? (
            <p ref={noteRef} tabIndex={-1} role="status" className="text-sm text-muted-foreground outline-none">
              {note}
            </p>
          ) : null}
          <button type="submit" aria-disabled={busy} className={primaryClass}>
            {busy ? "Checking the code…" : "Confirm and log in"}
          </button>
          <button type="button" aria-disabled={busy || wait > 0} onClick={askNewCode} className={secondaryClass}>
            {waitLabel}
          </button>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <button type="button" className={linkClass} onClick={() => go("signup")}>
              Use a different email
            </button>
          </div>
        </form>
      ) : null}

      {screen === "forgot" ? (
        <form onSubmit={submitForgot} className="flex flex-col gap-5">
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Forgot your password?
          </h1>
          <p className={bodyClass}>Type your email and we will send you a code to set a new password.</p>
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} />
          {robotBox}
          <ErrorLine outcome={error}>
            {error?.code === "not_registered" ? (
              <Link href="/signup" className={linkClass}>
                Sign up
              </Link>
            ) : null}
          </ErrorLine>
          <button type="submit" aria-disabled={busy} className={primaryClass}>
            {busy ? "Sending the code…" : "Send code"}
          </button>
          <button type="button" className={linkClass} onClick={() => go("login")}>
            Back to log in
          </button>
        </form>
      ) : null}

      {screen === "reset" ? (
        <form onSubmit={submitReset} className="flex flex-col gap-5">
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Set a new password
          </h1>
          <p className={cn(bodyClass, "break-words")}>
            We sent a {CODE_LENGTH}-digit code to <strong className="text-ink">{email}</strong>. It works for 10 minutes.
          </p>
          <CodeField inputRef={codeRef} value={code} onChange={setCode} />
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            hint={`At least ${MIN_PASSWORD} characters.`}
          />
          <ErrorLine outcome={error} />
          {note ? (
            <p ref={noteRef} tabIndex={-1} role="status" className="text-sm text-muted-foreground outline-none">
              {note}
            </p>
          ) : null}
          <button type="submit" aria-disabled={busy} className={primaryClass}>
            {busy ? "Saving…" : "Change password and log in"}
          </button>
          {robotBox}
          <button type="button" aria-disabled={busy || wait > 0} onClick={askNewCode} className={secondaryClass}>
            {waitLabel}
          </button>
          <button type="button" className={linkClass} onClick={() => go("login")}>
            Back to log in
          </button>
        </form>
      ) : null}
    </section>
  );
}

/** The 6-digit box: digits only, big and spaced, one-time-code so phones offer the code from the email. */
function CodeField({
  inputRef,
  value,
  onChange,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange(value: string): void;
}) {
  return (
    <Field label={`${CODE_LENGTH}-digit code`}>
      {({ id, describedBy }) => (
        <input
          ref={inputRef}
          id={id}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          required
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))}
          aria-describedby={describedBy}
          className="min-h-14 w-full rounded-lg border border-input/70 bg-card px-3 text-center font-mono text-2xl tracking-[0.5em] text-ink outline-none transition-shadow placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/50"
        />
      )}
    </Field>
  );
}

/** Log in and Sign up, as two buttons. Pressed one is marked, so screen readers say which page it is. */
function TabRow({ view, onChange }: { view: "login" | "signup"; onChange(next: AuthView): void }) {
  return (
    <div role="group" aria-label="Log in or sign up" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
      <TabButton active={view === "login"} onClick={() => onChange("login")}>
        Log in
      </TabButton>
      <TabButton active={view === "signup"} onClick={() => onChange("signup")}>
        Sign up
      </TabButton>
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
        "min-h-11 rounded-md text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-card text-ink shadow-panel" : "text-muted-foreground hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

const titleClass = "text-[1.4rem] font-medium leading-snug tracking-[-0.035em] text-ink outline-none";
const bodyClass = "mt-2 text-sm leading-relaxed text-muted-foreground";
const linkInlineClass =
  "inline-flex min-h-11 items-center rounded font-medium text-ink underline decoration-ink/30 underline-offset-4 outline-none hover:decoration-ink focus-visible:ring-2 focus-visible:ring-ring";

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
