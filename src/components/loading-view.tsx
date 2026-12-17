"use client";

import { FileCheck2, LoaderCircle } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { quickScan } from "@/plug/client";

/** While the review runs: the client's message at once as a bubble (vague words marked), then a loading reply. */
export function LoadingView({ text }: { text: string }) {
  const [checking, setChecking] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The Review button has just disappeared, so keyboard focus moves here instead of being lost. If the user is
    // outside the page (a chat opened from the list, which is still being reviewed), focus stays there.
    const focused = document.activeElement;
    const main = heading.current?.closest("main");
    if (!main || !focused || focused === document.body || main.contains(focused)) {
      heading.current?.focus({ preventScroll: true });
    }
    const timer = setTimeout(() => setChecking(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm border border-hairline bg-brand-soft px-4 py-3 text-base leading-7 break-words whitespace-pre-wrap text-ink">
          <VagueText text={text} />
        </p>
      </div>

      <div className="flex gap-3">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-white">
          <FileCheck2 className="size-4" strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1 rounded-xl bg-card p-5 shadow-panel">
          <h2 ref={heading} tabIndex={-1} className="sr-only">
            Reviewing your message
          </h2>
          <p role="status" className="flex items-center gap-2.5 font-medium text-ink">
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
            {checking ? "Checking every quote…" : "Reading the message…"}
          </p>
          <div aria-hidden="true" className="mt-6 space-y-3">
            {["w-3/4", "w-full", "w-5/6", "w-2/3"].map((width, index) => (
              <div
                key={index}
                style={{ animationDelay: `${index * 120}ms` }}
                className={`h-10 animate-shimmer rounded-md bg-[linear-gradient(90deg,#efede8_25%,#f8f7f4_50%,#efede8_75%)] bg-[length:200%_100%] motion-reduce:animate-none ${width}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function VagueText({ text }: { text: string }) {
  const hits = quickScan(text).vague;
  const parts = hits.map((hit, index) => (
    <Fragment key={hit.start}>
      {text.slice(index === 0 ? 0 : hits[index - 1].end, hit.start)}
      <mark
        title={hit.why}
        className="rounded-sm bg-unclear-bg text-foreground underline decoration-unclear decoration-dotted decoration-2 underline-offset-4"
      >
        {text.slice(hit.start, hit.end)}
      </mark>
    </Fragment>
  ));
  return (
    <>
      {parts}
      {text.slice(hits.at(-1)?.end ?? 0)}
    </>
  );
}
