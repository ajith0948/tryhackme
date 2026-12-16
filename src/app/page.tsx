import { loginMethods, redisOn } from "@/accounts/config";
import { AppShell } from "@/components/app-shell";
import { FirstPageScript } from "@/components/first-page";

/**
 * Made once, when the site is built, so it opens at once. That is also when the keys are read: after adding a key on
 * Vercel, deploy again (docs/ACCOUNTS.md, "Switching it on").
 */
export default function Home() {
  return (
    <>
      <FirstPageScript />
      <AppShell methods={loginMethods()} redisOn={redisOn()} />
    </>
  );
}
