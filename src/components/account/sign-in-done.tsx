"use client";

/** The end of a Google or GitHub login, in the small window or the same tab. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { finishSignIn, watchAccount } from "@/lib/account-client";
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
export function SignInDone({ error, smallWindow }: { error: string; smallWindow: boolean }) {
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

  // Nobody logged in: the link goes to the log in page. A failed small window has no app to go back to, so no link there.
  const showLink = who === "out" && !(smallWindow && failed);

  return (
    <div className="rounded-2xl border bg-white p-6 shadow-panel">
      <h1 ref={headingRef} tabIndex={-1} className="text-lg font-semibold leading-snug text-ink outline-none">
        {text}
      </h1>
      {showLink ? (
        <Link href="/login" className={cn(primaryClass, "mt-5")}>
          Log in
        </Link>
      ) : null}
      {who === "in" && !failed && !smallWindow ? (
        <Link href="/app" className={cn(primaryClass, "mt-5")}>
          Go to my chats
        </Link>
      ) : null}
    </div>
  );
}
