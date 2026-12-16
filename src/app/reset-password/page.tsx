import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ResetCard } from "@/components/account/reset-card";

export const metadata: Metadata = { title: "Set a new password · BriefReady" };

/** The page the reset email links to. Next 16: searchParams is a Promise, so it is awaited. */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const { token, error } = await searchParams;
  const link = typeof token === "string" ? token : "";

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Brand />
        {link && !error ? (
          <ResetCard token={link} />
        ) : (
          <div className="rounded-2xl border bg-white p-6 shadow-panel">
            <h1 className="text-lg font-semibold leading-snug text-ink">This link has expired. Ask for a new one.</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Press Log in, then Forgot password?</p>
            {/* Same look as the blue button on the reset card. Written out here: this page runs on the server. */}
            <Link
              href="/?page=about#login-card"
              className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Log in
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
