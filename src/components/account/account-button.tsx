/** The account button for the sidebar and the phone header. Logged out: "Log in". Logged in: a round badge and the name. */
import type { Account } from "@/lib/account-types";
import { cn } from "@/lib/utils";

interface AccountButtonProps {
  account: Account;
  onOpen(): void;
  /** Phone header: the badge alone. */
  compact?: boolean;
}

export function AccountButton({ account, onOpen, compact = false }: AccountButtonProps) {
  const { user, loading } = account;
  // The same size as the button, so nothing moves when the answer comes.
  if (loading) return <div aria-hidden="true" className={cn("h-11 shrink-0 rounded-xl bg-muted", compact ? "w-20" : "w-full")} />;

  if (!user) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          compact ? "w-20" : "w-full",
        )}
      >
        Log in
      </button>
    );
  }

  const name = user.name.trim() || user.email;
  const initial = Array.from(name)[0]?.toUpperCase() ?? "?";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Your account: ${name}`}
      title={name}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center gap-2.5 rounded-xl px-2 text-left text-sm font-semibold text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "shrink-0 justify-center" : "w-full",
      )}
    >
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-primary">
        {initial}
      </span>
      {compact ? null : <span className="min-w-0 truncate">{name}</span>}
    </button>
  );
}
