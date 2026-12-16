"use client";

/**
 * `/?page=about` opens the About page (the reset-password page links there).
 *
 * The page is made once, when the site is built, so only the browser can read the address. React starts a moment after
 * the page is drawn, and the review page would flash first. So a tiny script runs while the HTML is being read and
 * marks <html>, and app-shell.tsx stays invisible until React shows the right page.
 * See node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md.
 */
import { useSyncExternalStore } from "react";

const SCRIPT = `if(new URLSearchParams(location.search).get("page")==="about")document.documentElement.dataset.firstPage="about"`;

/** For the app's outermost box, until React knows which page to show. */
export const HIDE_UNTIL_READY = "[[data-first-page=about]_&]:invisible";

const asksForAbout = () => new URLSearchParams(window.location.search).get("page") === "about";
const never = () => () => {};

/** False on the server and for React's first pass, then the truth, before the next picture is drawn. */
export function useAsksForAbout(): boolean {
  return useSyncExternalStore(never, asksForAbout, () => false);
}

export function FirstPageScript() {
  return (
    <script
      // React warns about a script it draws in the browser, where it would not run anyway. Plain text there.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT }}
    />
  );
}
