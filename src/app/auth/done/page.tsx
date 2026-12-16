import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { SignInDone } from "@/components/account/sign-in-done";

export const metadata: Metadata = { title: "Log in · BriefReady" };

/**
 * Where Google and GitHub end. `?window=small` is set by account-client.ts when the page is in the small window.
 * Next 16: searchParams is awaited.
 */
export default async function AuthDonePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; window?: string | string[] }>;
}) {
  const { error, window: opened } = await searchParams;
  // The code says why it failed (account_not_linked, email_not_verified, ...). Only the code is used, never its text.
  const reason = (Array.isArray(error) ? error[0] : error) ?? "";

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Brand />
        <SignInDone error={reason} smallWindow={opened === "small"} />
      </div>
    </main>
  );
}
