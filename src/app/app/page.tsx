import { headers } from "next/headers";
import { getSessionUser } from "@/accounts/auth";
import { AppShell } from "@/components/app-shell";

/**
 * The app. Logged-in people get their saved chats. Everyone else uses it as a guest: the same review, but the chats
 * stay in the tab and are gone after a refresh. If the database is down, the visitor is a guest too.
 */
export default async function AppPage() {
  let loggedIn = false;
  try {
    loggedIn = (await getSessionUser({ headers: await headers() })) !== null;
  } catch {
    loggedIn = false;
  }
  return <AppShell guest={!loggedIn} />;
}
