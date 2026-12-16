import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/accounts/auth";
import { AppShell } from "@/components/app-shell";

/** The app. Only people who are logged in see it: everyone else goes to the login page. */
export default async function AppPage() {
  // Asks the database. If it is down, treat the visitor as not logged in. redirect() must stay outside this try.
  let loggedIn = false;
  try {
    loggedIn = (await getSessionUser({ headers: await headers() })) !== null;
  } catch {
    loggedIn = false;
  }
  if (!loggedIn) redirect("/login");
  return <AppShell />;
}
