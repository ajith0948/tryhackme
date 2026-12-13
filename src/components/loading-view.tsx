"use client";

import { ClipboardCheck, LoaderCircle, MessageSquareText } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Panel } from "@/components/panel";
import { quickScan } from "@/plug/client";

/** Both cards while the review runs: the message at once (vague words marked), and placeholders for the results. */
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
    <>
      <Panel
        id="loading-message"
        icon={MessageSquareText}
        tone="blue"
        title="Your client's message"
        subtitle="Vague words are marked while we read it."
        step="01 / INPUT"
        className="lg:sticky lg:top-6 lg:self-start"
      >
        <h2 ref={heading} tabIndex={-1} className="sr-only">
          Reviewing your message
        </h2>
        <p className="max-h-96 overflow-y-auto px-5 py-6 text-base leading-7 break-words whitespace-pre-wrap text-[#3d4a5e] sm:px-6">
          <VagueText text={text} />
        </p>
      </Panel>

      <Panel
        id="loading-results"
        icon={ClipboardCheck}
        tone="green"
        title="Your project review"
        subtitle="Working on it, this takes a few seconds."
        step="02 / CLARITY"
      >
        <div className="px-5 py-6 sm:px-6">
          <p role="status" className="flex items-center gap-2.5 font-semibold text-primary">
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
            {checking ? "Checking every quote…" : "Reading the message…"}
          </p>
          <div aria-hidden="true" className="mt-6 space-y-3">
            {["w-3/4", "w-full", "w-5/6", "w-full", "w-2/3", "w-5/6"].map((width, index) => (
              <div
                key={index}
                style={{ animationDelay: `${index * 120}ms` }}
                className={`h-12 animate-shimmer rounded-xl bg-[linear-gradient(90deg,#eef2f8_25%,#f8faff_50%,#eef2f8_75%)] bg-[length:200%_100%] motion-reduce:animate-none ${width}`}
              />
            ))}
          </div>
        </div>
      </Panel>
    </>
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
