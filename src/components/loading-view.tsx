"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { quickScan } from "@/plug/client";

/** The message appears at once, with its vague words highlighted, while the review runs. */
export function LoadingView({ text }: { text: string }) {
  const [checking, setChecking] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The Review button has just disappeared, so keyboard focus moves here instead of being lost.
    heading.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setChecking(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <h1 ref={heading} tabIndex={-1} className="sr-only">
        Reviewing your message
      </h1>
      <p role="status" className="font-medium text-navy lg:col-start-2 lg:row-start-1">
        {checking ? "Checking every quote…" : "Reading the message…"}
      </p>

      <section
        aria-labelledby="loading-message"
        className="rounded-xl bg-panel p-4 lg:col-start-1 lg:row-span-2 lg:row-start-1"
      >
        <h2 id="loading-message" className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Client&apos;s message
        </h2>
        <p className="leading-7 break-words whitespace-pre-wrap">
          <VagueText text={text} />
        </p>
      </section>

      <div aria-hidden="true" className="space-y-3 lg:col-start-2 lg:row-start-2">
        {["w-3/4", "w-full", "w-5/6", "w-full", "w-2/3"].map((width, index) => (
          <div key={index} className={`h-10 animate-pulse rounded-lg bg-panel motion-reduce:animate-none ${width}`} />
        ))}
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
