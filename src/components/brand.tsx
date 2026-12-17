import { FileCheck2 } from "lucide-react";

/** The BriefReady logo: a teal tile with a checked page, and the name. */
export function Brand() {
  return (
    <div className="flex items-center gap-2.5 pl-2">
      <span className="grid size-8 place-items-center rounded-lg bg-brand text-white">
        <FileCheck2 aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
      </span>
      <span className="text-[1.3rem] leading-none font-medium tracking-[-0.04em] text-ink">
        briefready<span className="text-brand">.</span>
      </span>
    </div>
  );
}
