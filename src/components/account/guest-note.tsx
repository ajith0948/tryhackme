import Link from "next/link";
import { UserRound } from "lucide-react";

const BUTTON =
  "flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

/** The bottom of the sidebar for a guest: what being a guest means, and the way to keep chats. */
export function GuestNote() {
  return (
    <div className="px-2">
      <p className="flex items-start gap-2 text-sm leading-snug text-muted-foreground">
        <UserRound aria-hidden="true" className="mt-px size-4 shrink-0 text-ink-soft" />
        <span>
          <strong className="font-medium text-ink">You&apos;re a guest.</strong> Chats stay in this tab and are gone
          after a refresh. Log in to keep them.
        </span>
      </p>
      <div className="mt-3 flex gap-2">
        <Link href="/login" className={`${BUTTON} bg-primary text-primary-foreground hover:bg-ink-soft`}>
          Log in
        </Link>
        <Link href="/signup" className={`${BUTTON} bg-card text-ink shadow-panel hover:shadow-lift`}>
          Sign up
        </Link>
      </div>
    </div>
  );
}
