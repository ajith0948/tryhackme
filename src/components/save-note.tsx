import { ShieldCheck, TriangleAlert } from "lucide-react";
import type { SaveStatus } from "@/lib/use-saved-chats";
import { cn } from "@/lib/utils";

/** Where the chats are right now, in one plain line. Shown only when there is something to say. */
const WORDS: Record<Exclude<SaveStatus, "guest" | "saved">, string> = {
  loading: "Loading your chats…",
  saving: "Saving…",
  retrying: "Not saved yet. Trying again.",
  full: "Your account is full. Delete a chat to save new ones.",
  refused: "One chat can't be saved. It may be too long.",
  "signed-out": "You were logged out. Log in again to save your chats.",
};

const PROBLEMS: SaveStatus[] = ["retrying", "full", "refused", "signed-out"];

/** The line for a save that is not going well, or "" when all is fine. */
export function saveProblem(status: SaveStatus): string {
  return PROBLEMS.includes(status) ? WORDS[status as keyof typeof WORDS] : "";
}

interface SaveNoteProps {
  status: SaveStatus;
  className?: string;
}

/** One quiet line above the profile button. Nothing is shown when all is saved. */
export function SaveNote({ status, className }: SaveNoteProps) {
  if (status === "guest" || status === "saved") return null;
  const problem = saveProblem(status) !== "";
  const Icon = problem ? TriangleAlert : ShieldCheck;
  return (
    <div className={cn("flex items-start gap-2 text-sm leading-snug text-muted-foreground", className)}>
      <Icon aria-hidden="true" className={cn("mt-px size-4 shrink-0", problem ? "text-unclear" : "text-brand")} />
      <p className={cn("min-w-0", problem && "font-medium text-unclear")}>{WORDS[status as keyof typeof WORDS]}</p>
    </div>
  );
}
