"use client";

import { useState } from "react";
import { PasteBox } from "@/components/paste-box";

export function ReviewApp() {
  const [text, setText] = useState("");

  return (
    <>
      <header className="border-b-2 border-gold">
        <p className="mx-auto w-full max-w-6xl px-4 py-3 text-xl font-bold text-navy">BriefReady</p>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <PasteBox text={text} onChange={setText} onReview={() => {}} />
      </main>
    </>
  );
}
