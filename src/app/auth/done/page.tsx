import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { SignInDone } from "@/components/account/sign-in-done";

export const metadata: Metadata = { title: "Log in · BriefReady" };

/**
 * Where Google, GitHub and the link in the sign-up email end. `?window=small` is set by account-client.ts when the page
 * is in the small window. `?from=email` is the link in the email, which only confirms the address. Next 16: searchParams
 * is awaited.
 */
export default async function AuthDonePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; window?: string | string[]; from?: string | string[] }>;
}) {
  const { error, window: opened, from } = await searchParams;
  const fromValue = Array.isArray(from) ? from[0] : from;
  // The code says why it failed (account_not_linked, email_not_verified, ...). Only the code is used, never its text.
  const reason = (Array.isArray(error) ? error[0] : error) ?? "";

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Brand />
        <SignInDone error={reason} smallWindow={opened === "small"} fromEmail={fromValue === "email"} />
      </div>
    </main>
  );
}
