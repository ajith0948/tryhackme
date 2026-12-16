import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSessionUser } from "@/accounts/auth";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = { title: "BriefReady" };

/** Logged in: straight to the app. If the database is down, the visitor page is shown. */
export default async function Home() {
  let user = null;
  try {
    user = await getSessionUser({ headers: await headers() });
  } catch {
    user = null;
  }
  if (user) redirect("/app");
  return <LandingPage />;
}
