import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { loginMethods } from "@/accounts/config";
import { getSessionUser } from "@/accounts/auth";
import { AuthPage } from "@/components/account/auth-page";

export const metadata: Metadata = { title: "Log in · BriefReady" };

/** Logged in: straight to the app. If the database is down, the login card is shown as for a visitor. */
export default async function LoginPage() {
  let user = null;
  try {
    user = await getSessionUser({ headers: await headers() });
  } catch {
    user = null;
  }
  if (user) redirect("/app");
  return <AuthPage methods={loginMethods()} initialView="login" />;
}
