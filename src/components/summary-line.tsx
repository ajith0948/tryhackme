import type { ReviewResult } from "@/contract";
import { LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

const ORDER = ["confirmed", "unclear", "missing"] as const;

/** ✓ Confirmed 4   ? Unclear 4   ○ Missing 6 */
export function SummaryLine({ summary }: { summary: ReviewResult["summary"] }) {
  return (
    <ul aria-label="Summary" className="flex flex-wrap gap-2">
      {ORDER.map((label) => {
        const { word, icon: Icon, chip } = LABELS[label];
        return (
          <li key={label} className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold", chip)}>
            <Icon aria-hidden="true" className="size-4" />
            {word} {summary[label]}
          </li>
        );
      })}
    </ul>
  );
}
