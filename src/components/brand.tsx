import { FileCheck2 } from "lucide-react";

/** The BriefReady logo: a blue tile with a checked page, and the name. */
export function Brand() {
  return (
    <div className="flex items-center gap-2.5 pl-2">
      <span className="grid size-9 place-items-center rounded-xl bg-brand text-white shadow-[0_4px_10px_rgb(57_120_234/0.3)]">
        <FileCheck2 aria-hidden="true" className="size-5" strokeWidth={2.2} />
      </span>
      <span className="text-[1.35rem] leading-none font-bold tracking-tight text-ink">
        brief<span className="text-brand">ready</span>
        <span className="text-brand">.</span>
        <small aria-hidden="true" className="mt-1.5 block text-[0.68rem] font-bold tracking-[0.06em] whitespace-nowrap text-[#5d6c82]">
          YOUR BRIEF, MADE CLEAR
        </small>
      </span>
    </div>
  );
}
