import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import type { LoginMethods } from "@/lib/account-types";
import { LoginCard } from "./login-card";
import { TryWithout } from "./try-without";

const TICKS = [
  "See what is Confirmed, Unclear and Missing, with the client's own words.",
  "Get the questions to send your client, ready to copy.",
  "Keep every chat saved to your account, encrypted.",
];

/** The login and sign-up page: the brand, a soft blue panel on laptops, and the login card. */
export function AuthPage({ methods, initialView }: { methods: LoginMethods; initialView: "login" | "signup" }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-4 py-5 sm:px-8">
        <Link href="/" className="inline-flex rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Brand />
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-4 pb-12 sm:px-8 lg:grid-cols-2 lg:gap-14">
        <aside aria-label="About BriefReady" className="hidden p-2 lg:block">
          <p className="text-[2.4rem] leading-[1.1] font-medium tracking-[-0.045em] text-balance text-ink">
            Turn vague requests into clear briefs<span className="text-brand">.</span>
          </p>
          <ul className="mt-8 divide-y divide-hairline border-y border-hairline">
            {TICKS.map((tick) => (
              <li key={tick} className="flex gap-3 py-3.5 text-base leading-relaxed text-ink-soft">
                <CircleCheck aria-hidden="true" className="mt-1 size-4 shrink-0 text-confirmed" />
                <span>{tick}</span>
              </li>
            ))}
          </ul>
        </aside>

        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
          <TryWithout demoOn={methods.email} />
          <LoginCard methods={methods} initialView={initialView} />
        </div>
      </main>
    </div>
  );
}
