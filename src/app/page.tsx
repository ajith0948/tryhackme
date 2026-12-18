import type { Metadata } from "next";
import { headers } from "next/headers";
import { getSessionUser } from "@/accounts/auth";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = { title: "BriefReady" };

/** Everyone lands here. Logged in, the buttons open the app instead of asking to sign up. If the database is down, the visitor page is shown. */
export default async function Home() {
  let user = null;
  try {
    user = await getSessionUser({ headers: await headers() });
  } catch {
    user = null;
  }
  return <LandingPage loggedIn={user !== null} />;
}
