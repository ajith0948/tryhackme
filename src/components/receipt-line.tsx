"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";
import { useId, useState } from "react";
import type { Receipt, Rejection } from "@/contract";
import { cn } from "@/lib/utils";

/** "Checked by code: AI proposed 9 · 8 verified · 1 rejected". Click it to see what the code refused. */
export function ReceiptLine({ receipt }: { receipt: Receipt | null }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  if (receipt === null || receipt.proposed === 0) return null;

  const nothingWrong = receipt.rejected.length === 0 && receipt.downgraded.length === 0;

  return (
    <div className="animate-fade-up rounded-lg border border-hairline text-sm transition-colors [animation-delay:200ms] hover:bg-panel/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
      >
        <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-confirmed" />
        <span className="min-w-0 flex-1 break-words text-ink">
          Checked by code:{" "}
          <span className="font-mono text-xs text-ink-soft">
            AI proposed {receipt.proposed} · {receipt.verified} verified · {receipt.rejected.length} rejected
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>
      {open && (
        <div id={detailsId} className="animate-fade-in space-y-3 border-t px-3.5 py-3 break-words">
          {nothingWrong && <p>Every point the AI proposed is in the client&apos;s own words.</p>}
          {receipt.rejected.length > 0 && (
            <ul className="space-y-2">
              {receipt.rejected.map((claim, index) => (
                <li key={index} className="rounded-md bg-paper px-3 py-2 shadow-panel">
                  <span className="sr-only">Rejected: </span>
                  <ClaimText claim={claim} struck />
                  <span className="block text-muted-foreground">{claim.reason}</span>
                </li>
              ))}
            </ul>
          )}
          {receipt.downgraded.length > 0 && (
            <ul className="space-y-2">
              {receipt.downgraded.map((claim, index) => (
                <li key={index} className="rounded-md bg-paper px-3 py-2 shadow-panel">
                  <span className="font-medium text-unclear">Moved to Unclear: </span>
                  <ClaimText claim={claim} />
                  <span className="block text-muted-foreground">{claim.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ClaimText({ claim, struck = false }: { claim: Rejection; struck?: boolean }) {
  const Wrapper = struck ? "s" : "span";
  return (
    <>
      <Wrapper className="font-medium">{claim.title}</Wrapper>
      {claim.quote !== null && <Wrapper className="text-muted-foreground"> “{claim.quote}”</Wrapper>}
    </>
  );
}
