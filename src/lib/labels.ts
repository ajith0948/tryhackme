import { Check, Circle, CircleQuestionMark, type LucideIcon } from "lucide-react";
import type { Label } from "@/contract";

export interface LabelStyle {
  word: string;
  icon: LucideIcon;
  /** Pale background with dark text, for the summary chips. */
  chip: string;
  text: string;
  /** Left edge of a point card. */
  edge: string;
  /** Highlight in the client's message: solid underline for Confirmed, dotted for Unclear. */
  mark: string;
}

/** Colour is never used alone: every label also has its icon and word (SCREEN.md, "Colours"). */
export const LABELS: Record<Label, LabelStyle> = {
  confirmed: {
    word: "Confirmed",
    icon: Check,
    chip: "bg-confirmed-bg text-confirmed",
    text: "text-confirmed",
    edge: "border-l-confirmed",
    mark: "bg-confirmed-bg decoration-solid decoration-confirmed",
  },
  unclear: {
    word: "Unclear",
    icon: CircleQuestionMark,
    chip: "bg-unclear-bg text-unclear",
    text: "text-unclear",
    edge: "border-l-unclear",
    mark: "bg-unclear-bg decoration-dotted decoration-unclear",
  },
  missing: {
    word: "Missing",
    icon: Circle,
    chip: "bg-missing-bg text-missing",
    text: "text-missing",
    edge: "border-l-missing",
    mark: "",
  },
};
