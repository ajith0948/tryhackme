"use client";

/** The "Set a new password" card, opened from the link in the email. Words: docs/ACCOUNTS.md. */
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { resetPassword } from "@/lib/account-client";
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/account-types";
import { ErrorLine, PasswordField, primaryClass, secondaryClass, useHeadingFocus, useSend, type Failure } from "./account-parts";

export function ResetCard({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [done, setDone] = useState(false);
  const { busy, error, setError, send } = useSend();
  const headingRef = useHeadingFocus<HTMLHeadingElement>(done ? "done" : "form");

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = checkPassword(password, again);
    if (problem) {
      setError(problem);
      return;
    }
    void send(
      () => resetPassword({ token, password }),
      () => {
        // Never keep a password after a success.
        setPassword("");
        setAgain("");
        setDone(true);
      },
    );
  }

  return (
    <div className="rounded-2xl border bg-white p-6 shadow-panel">
      {done ? (
        <>
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Password changed. Log in with your new password.
          </h1>
          {/* The login card is on the About page. */}
          <Link href="/?page=about#login-card" className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            Log in
          </Link>
        </>
      ) : (
        <>
          <h1 ref={headingRef} tabIndex={-1} className={titleClass}>
            Set a new password
          </h1>
          <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={password}
              onChange={setPassword}
              hint={`At least ${MIN_PASSWORD} characters.`}
            />
            <PasswordField label="Type it again" autoComplete="new-password" value={again} onChange={setAgain} />
            <ErrorLine outcome={error}>
              {/* The link in the email can run out while the person types. Then they need a way to ask for a new one. */}
              {error?.code === "link_expired" ? (
                <Link href="/?page=about#login-card" className={secondaryClass}>
                  Ask for a new one
                </Link>
              ) : null}
            </ErrorLine>
            <button type="submit" aria-disabled={busy} className={primaryClass}>
              {busy ? "Saving…" : "Save password"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}

const titleClass = "text-lg font-semibold leading-snug text-ink outline-none";

/** Length and match checks, with a plain message. Null when the two entries are fine. */
function checkPassword(password: string, again: string): Failure | null {
  if (password.length < MIN_PASSWORD) {
    return { ok: false, code: "weak_password", message: `Your password needs at least ${MIN_PASSWORD} characters.` };
  }
  if (password.length > MAX_PASSWORD) {
    return { ok: false, code: "weak_password", message: `Your password can be at most ${MAX_PASSWORD} characters.` };
  }
  if (password !== again) {
    return { ok: false, code: "weak_password", message: "The two passwords don't match. Type the same one twice." };
  }
  return null;
}
