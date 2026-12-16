"use client";

/** The end of a login: in the small Google or GitHub window, or in the tab the email link opened. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { finishSignIn, tellConfirmed, watchAccount } from "@/lib/account-client";
import { cn } from "@/lib/utils";
import { primaryClass } from "./account-parts";

type Who = "checking" | "in" | "out";

/** Why Google or GitHub said no, in plain words. Any other code gets the general sentence. */
const WHY = new Map([
  [
    "account_not_linked",
    "This email already has an account here, made another way. Log in the way you did the first time, or use Forgot password.",
  ],
  ["email_not_verified", "That email is not confirmed with Google or GitHub yet. Confirm it there, then try again."],
]);

/** `error` is the code from the address ("" when there is none). Its text is never shown, only the sentence above. */
export function SignInDone({ error, smallWindow, fromEmail }: { error: string; smallWindow: boolean; fromEmail: boolean }) {
  // The link in the email only confirms the address. It logs nobody in, so that tab never asks who is logged in.
  if (fromEmail) return <EmailDone failed={error !== ""} />;
  return <LoginDone error={error} smallWindow={smallWindow} />;
}

/** The link in the sign-up email: the address is confirmed, or the link has expired. */
function EmailDone({ failed }: { failed: boolean }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const told = useRef(false);

  useEffect(() => {
    // Only once, even if React runs the effect twice in development. A link that did not work confirms nothing.
    if (failed || told.current) return;
    told.current = true;
    tellConfirmed();
  }, [failed]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [failed]);

  return (
    <div className="rounded-2xl border bg-white p-6 shadow-panel">
      <h1 ref={headingRef} tabIndex={-1} className="text-lg font-semibold leading-snug text-ink outline-none">
        {failed ? "This link doesn't work any more." : "Your email is confirmed."}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {failed
          ? "Log in with your email and password, and we'll offer to send a new one."
          : "Go back to the BriefReady tab and log in, or log in here."}
      </p>
      {/* The full-width blue button, like the one after a password change. The login card is on the About page. */}
      <Link href="/?page=about#login-card" className={cn(primaryClass, "mt-5")}>
        Log in
      </Link>
    </div>
  );
}

/** Google or GitHub: says whether the login worked, and closes the small window when it did. */
function LoginDone({ error, smallWindow }: { error: string; smallWindow: boolean }) {
  const failed = error !== "";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const told = useRef(false);
  // Asked from the server, not assumed: the page is also opened with no login at all.
  const [who, setWho] = useState<Who>("checking");

  useEffect(() => {
    return watchAccount((account) => {
      if (account.loading) return;
      setWho(account.user ? "in" : "out");
    });
  }, []);

  useEffect(() => {
    // Only once, even if React runs the effect twice in development.
    // Only when someone is really logged in: the first tab must not be told that login worked otherwise.
    if (!failed && who === "in" && !told.current) {
      told.current = true;
      finishSignIn(smallWindow);
    }
  }, [failed, who, smallWindow]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [failed, who]);

  const why = WHY.get(error);
  // In the small window "Close this window" is the way back. In a normal tab there is nothing to close.
  const failedText = why
    ? smallWindow
      ? `${why} Close this window to go back.`
      : why
    : smallWindow
      ? "That didn't work. Close this window and try again."
      : "That didn't work. Please try again.";

  const text = failed
    ? failedText
    : who === "in"
      ? "You're logged in. You can close this window."
      : who === "out"
        ? "You're not logged in yet."
        : "Checking your login…";

  // Nobody logged in: the link goes to the login card. A failed small window has no app to go back to, so no link there.
  const showLink = who !== "in" && !(smallWindow && (failed || who === "checking"));

  return (
    <div className="rounded-2xl border bg-white p-6 shadow-panel">
      <h1 ref={headingRef} tabIndex={-1} className="text-lg font-semibold leading-snug text-ink outline-none">
        {text}
      </h1>
      {showLink ? (
        <Link
          href={who === "out" ? "/?page=about#login-card" : "/"}
          className="mt-5 inline-flex min-h-11 items-center rounded text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {who === "out" ? "Go to BriefReady to log in" : "Go to BriefReady"}
        </Link>
      ) : null}
    </div>
  );
}
