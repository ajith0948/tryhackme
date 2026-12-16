"use client";

/** Cloudflare's "I am not a robot" box. Loaded once per page, and only when the site has a key. */
import { useEffect, useRef } from "react";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The part of window.turnstile this box uses. */
interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

interface Widget {
  api: TurnstileApi;
  id: string;
}

/** One load for the whole page. Cleared on failure, so a later try can load it again. */
let loading: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    const fail = () => {
      script.remove();
      loading = null;
      reject(new Error("security check did not load"));
    };
    script.onload = () => {
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (api) resolve(api);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export interface TurnstileProps {
  siteKey: string;
  /** Goes up by one each time the answer is used, so the box starts again. */
  round: number;
  onToken(token: string | null): void;
  onFail(): void;
}

export function Turnstile({ siteKey, round, onToken, onFail }: TurnstileProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<Widget | null>(null);
  const shownRound = useRef(round);
  // The callbacks can change on every render. The box keeps the latest ones, so it is never drawn again for them.
  const latest = useRef({ onToken, onFail });

  useEffect(() => {
    latest.current = { onToken, onFail };
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // Set to true when this effect is cleaned up (unmount, or StrictMode's second run), so a late load does nothing.
    let cancelled = false;
    let widget: Widget | null = null;
    loadScript().then(
      (api) => {
        if (cancelled) return;
        const id = api.render(box, {
          sitekey: siteKey,
          theme: "light",
          size: "flexible",
          callback: (token: string) => latest.current.onToken(token),
          // An expired or timed-out answer is not usable: say so, and make a fresh one.
          "expired-callback": () => {
            latest.current.onToken(null);
            api.reset(id);
          },
          "timeout-callback": () => {
            latest.current.onToken(null);
            api.reset(id);
          },
          "error-callback": () => {
            latest.current.onToken(null);
            latest.current.onFail();
            return true;
          },
        });
        widget = { api, id };
        widgetRef.current = widget;
      },
      () => {
        if (!cancelled) latest.current.onFail();
      },
    );
    return () => {
      cancelled = true;
      if (widget) widget.api.remove(widget.id);
      widgetRef.current = null;
    };
  }, [siteKey]);

  // A used answer cannot be sent again: clear it and ask the box for a new one.
  useEffect(() => {
    if (shownRound.current === round) return;
    shownRound.current = round;
    latest.current.onToken(null);
    const widget = widgetRef.current;
    if (widget) widget.api.reset(widget.id);
  }, [round]);

  // Sized up front, so the page does not jump when the box appears.
  return <div ref={boxRef} className="min-h-[65px] w-full" />;
}
