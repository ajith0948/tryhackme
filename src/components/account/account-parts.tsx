"use client";

/** Small pieces shared by the login card, the reset card and the sidebar button. Words: docs/ACCOUNTS.md. */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_PASSWORD, type AccountOutcome } from "@/lib/account-types";

export type Failure = Extract<AccountOutcome, { ok: false }>;

/** Moves focus to a heading when the view it belongs to changes. Not on the first draw, and not when loading ends. */
export function useHeadingFocus<T extends HTMLElement>(view: string) {
  const ref = useRef<T>(null);
  const last = useRef(view);
  useEffect(() => {
    const before = last.current;
    if (before === view) return;
    last.current = view;
    if (before !== "loading") ref.current?.focus();
  }, [view]);
  return ref;
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-[#7f8ca0] bg-background px-3 text-base text-ink outline-none transition-shadow placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/50";

export const primaryClass =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-disabled:pointer-events-none aria-disabled:opacity-60";

// "Busy" uses aria-disabled, not disabled: a disabled button drops keyboard focus, and useSend ignores a second press anyway.
export const secondaryClass =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-60";

export const linkClass =
  "inline-flex min-h-11 items-center justify-center rounded text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** Label above a field. The hint, if any, is read with the field. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children({ id, describedBy: hint ? hintId : undefined })}
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  type = "text",
  autoComplete,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  type?: "text" | "email";
  autoComplete: "name" | "email";
  value: string;
  onChange(value: string): void;
}) {
  return (
    <Field label={label} hint={hint}>
      {({ id, describedBy }) => (
        <input
          id={id}
          name={autoComplete}
          type={type}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          className={inputClass}
        />
      )}
    </Field>
  );
}

/** A password box with a Show / Hide button that says what it does for screen readers. */
export function PasswordField({
  label,
  hint,
  autoComplete,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  onChange(value: string): void;
}) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} hint={hint}>
      {({ id, describedBy }) => (
        <div className="relative">
          <input
            id={id}
            name={autoComplete}
            type={shown ? "text" : "password"}
            autoComplete={autoComplete}
            required
            maxLength={MAX_PASSWORD}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={describedBy}
            className={cn(inputClass, "pr-20")}
          />
          <button
            type="button"
            aria-pressed={shown}
            aria-label={shown ? "Hide password" : "Show password"}
            onClick={() => setShown((s) => !s)}
            className="absolute inset-y-0 right-0 inline-flex min-h-11 items-center gap-1.5 rounded-r-xl px-3 text-sm font-semibold text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
          >
            {shown ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
            {shown ? "Hide" : "Show"}
          </button>
        </div>
      )}
    </Field>
  );
}

/** The one line of error above the main button. role="alert" so a screen reader says it. */
export function ErrorLine({ outcome, children }: { outcome: Failure | null; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!outcome) return;
    // The button that was pressed may be gone, and focus with it.
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
    // On a small window the line can be below the edge.
    box.current?.scrollIntoView({ block: "nearest" });
  }, [outcome]);
  if (!outcome) return null;
  return (
    <div ref={box} tabIndex={-1} className="scroll-mb-20 flex flex-col gap-2 outline-none">
      <p role="alert" className="text-sm font-medium text-destructive">
        {outcome.message}
      </p>
      {children}
    </div>
  );
}

/** Sending state for one form. A second press while sending does nothing, even before React re-renders. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<Failure | null>(null);

  async function send(task: () => Promise<AccountOutcome>, onOk: () => void) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const outcome = await task();
    busyRef.current = false;
    setBusy(false);
    if (outcome.ok) onOk();
    // "cancelled": the person closed the Google or GitHub window. They know, so there is nothing to say.
    else if (outcome.code !== "cancelled") setError(outcome);
  }

  return { busy, error, setError, send };
}

export function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" className="size-4 shrink-0">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.61z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.71A5.41 5.41 0 0 1 3.68 9c0-.6.1-1.18.29-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.99 8.99 0 0 0 9 0 9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function GitHubMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 text-black" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** A white Google or GitHub button with its mark. */
export function SocialButton({
  provider,
  disabled,
  onClick,
}: {
  provider: "google" | "github";
  disabled: boolean;
  onClick(): void;
}) {
  const name = provider === "google" ? "Google" : "GitHub";
  return (
    <button type="button" className={secondaryClass} aria-disabled={disabled} onClick={onClick}>
      {provider === "google" ? <GoogleMark /> : <GitHubMark />}
      Continue with {name}
    </button>
  );
}
