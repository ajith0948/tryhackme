"use client";

/** The way in without making an account: a guest visit. */
import Link from "next/link";
import { primaryClass } from "./account-parts";

export function TryWithout() {
  return (
    <section aria-labelledby="try-title" className="rounded-xl bg-brand-soft p-5 ring-1 ring-hairline ring-inset sm:p-6">
      <h2 id="try-title" className="text-base font-medium tracking-[-0.02em] text-ink">
        Just trying it out? No sign-up needed.
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Continue as a guest and use the whole app without an account.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Link href="/app" className={`${primaryClass} whitespace-nowrap sm:flex-auto`}>
          Continue as a guest
        </Link>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        As a guest you can review 10 messages an hour. Your chats stay in this tab only, so log in to keep them.
      </p>
    </section>
  );
}
