import { ShieldCheck, TriangleAlert } from "lucide-react";
import type { SaveStatus } from "@/lib/use-saved-chats";
import { cn } from "@/lib/utils";

/** Where the chats are right now, in one plain line. It must always be true. */
const WORDS: Record<SaveStatus, string> = {
  guest: "Chats stay in this tab. Refreshing clears them.",
  loading: "Loading your chats…",
  saving: "Saving…",
  saved: "Saved to your account.",
  retrying: "Not saved yet. Trying again.",
  full: "Your account is full. Delete a chat to save new ones.",
  refused: "One chat can't be saved. It may be too long.",
  "signed-out": "You were logged out. Log in again to save your chats.",
};

const PROBLEMS: SaveStatus[] = ["retrying", "full", "refused", "signed-out"];

/** The line for a save that is not going well, or "" when all is fine. */
export function saveProblem(status: SaveStatus): string {
  return PROBLEMS.includes(status) ? WORDS[status] : "";
}

interface SaveNoteProps {
  status: SaveStatus;
  /** Offers a guest to log in. Left out when login is not switched on. */
  onLogIn?(): void;
  className?: string;
}

export function SaveNote({ status, onLogIn, className }: SaveNoteProps) {
  const problem = saveProblem(status) !== "";
  const Icon = problem ? TriangleAlert : ShieldCheck;
  return (
    <div className={cn("flex items-start gap-2 text-sm leading-snug text-muted-foreground", className)}>
      <Icon aria-hidden="true" className={cn("mt-px size-4 shrink-0", problem ? "text-unclear" : "text-brand")} />
      <div className="min-w-0">
        <p className={problem ? "font-medium text-unclear" : undefined}>{WORDS[status]}</p>
        {status === "guest" && onLogIn && (
          <button
            type="button"
            onClick={onLogIn}
            className="-mb-2 flex min-h-11 items-center rounded font-semibold [@media(max-height:760px)]:hidden text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Log in to keep them
          </button>
        )}
      </div>
    </div>
  );
}
