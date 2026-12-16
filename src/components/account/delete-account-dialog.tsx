"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useId, useState, type FormEvent } from "react";
import { deleteAccount } from "@/lib/account-client";
import { inputClass } from "@/components/account/account-parts";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** false for someone who only uses Google or GitHub: they need no password. */
  hasPassword: boolean;
  /** Called just before the delete is sent, so the page does not send the person to the login page as the session ends. */
  onDeleting(deleting: boolean): void;
}

/** Asks once more before the account and all its chats are deleted for good. */
export function DeleteAccountDialog({ open, onOpenChange, hasPassword, onDeleting }: DeleteAccountDialogProps) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordId = useId();

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    onDeleting(true);
    const outcome = await deleteAccount(hasPassword ? { password } : {});
    if (outcome.ok) {
      window.location.assign("/");
      return;
    }
    setBusy(false);
    onDeleting(false);
    setError(outcome.message);
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-ink/30" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border bg-card p-6 shadow-panel outline-none">
          <AlertDialog.Title className="text-xl font-bold text-ink">Delete your account?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-base text-muted-foreground">
            Your account and all your chats are deleted for good.
          </AlertDialog.Description>
          <form onSubmit={remove} className="mt-5 space-y-4">
            {hasPassword && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={passwordId} className="text-sm font-semibold text-ink">
                  Password
                </label>
                <input
                  id={passwordId}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <AlertDialog.Close className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                Cancel
              </AlertDialog.Close>
              <button
                type="submit"
                aria-disabled={busy || undefined}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-destructive px-4 text-sm font-bold text-white outline-none transition-colors hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-60"
              >
                Delete my account
              </button>
            </div>
          </form>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
