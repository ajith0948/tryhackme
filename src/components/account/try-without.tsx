"use client";

/** Two ways in without making an account: the shared demo account (its login is shown on purpose) or a guest visit. */
import { useState } from "react";
import Link from "next/link";
import { signIn } from "@/lib/account-client";
import { DEMO_ACCOUNT } from "@/lib/account-types";
import { ErrorLine, primaryClass, secondaryClass, type Failure } from "./account-parts";

export function TryWithout({ demoOn }: { demoOn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure | null>(null);

  async function logInWithDemo() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const outcome = await signIn({ email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password });
    if (outcome.ok) {
      window.location.replace("/app");
      return;
    }
    setError(outcome);
    setBusy(false);
  }

  return (
    <section aria-labelledby="try-title" className="rounded-2xl border border-brand/30 bg-brand-soft p-5 sm:p-6">
      <h2 id="try-title" className="text-base font-semibold text-ink">
        Just trying it out? No sign-up needed.
      </h2>
      {demoOn ? (
        <>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Use the shared demo account. Everyone who uses it sees its chats, so don&apos;t paste real client messages.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl bg-white px-4 py-3 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-mono font-medium break-all text-ink">{DEMO_ACCOUNT.email}</dd>
            <dt className="text-muted-foreground">Password</dt>
            <dd className="font-mono font-medium break-all text-ink">{DEMO_ACCOUNT.password}</dd>
          </dl>
          <div className="mt-3">
            <ErrorLine outcome={error} />
          </div>
        </>
      ) : null}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {demoOn ? (
          <button type="button" onClick={logInWithDemo} aria-disabled={busy} className={`${primaryClass} sm:flex-1`}>
            {busy ? "Logging in…" : "Log in with the demo account"}
          </button>
        ) : null}
        <Link href="/app" className={`${secondaryClass} sm:flex-1`}>
          Continue as a guest
        </Link>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        As a guest your chats stay in this tab only, and you can review 10 messages an hour.
      </p>
    </section>
  );
}
