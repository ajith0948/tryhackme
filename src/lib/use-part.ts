"use client";

import { useEffect, useState } from "react";

const RETRY_MS = 3000;

/**
 * Downloads a part of the app after the page is ready, so the review page opens as fast as it did without that part.
 * null until it is here. A failed download is tried again and never breaks the page, so nothing typed is lost (that is
 * why this is not next/dynamic, which throws). Keep `load` outside the component, so it stays the same function.
 */
export function usePart<T>(needed: boolean, load: () => Promise<T>): T | null {
  const [part, setPart] = useState<{ value: T } | null>(null);
  const missing = needed && part === null;
  useEffect(() => {
    if (!missing) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      load().then(
        (value) => {
          if (live) setPart({ value });
        },
        () => {
          if (live) timer = setTimeout(start, RETRY_MS);
        },
      );
    };
    start();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [missing, load]);
  return part?.value ?? null;
}
