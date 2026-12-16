import Link from "next/link";
import { Brand } from "@/components/brand";

const LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#who", label: "Who it's for" },
];

const QUIET =
  "inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold whitespace-nowrap text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:px-4";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 text-sm font-bold whitespace-nowrap text-primary-foreground shadow-[0_4px_10px_rgb(57_120_234/0.25)] outline-none transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:px-5";

/** The sticky top bar. Phones get the brand and the two buttons only. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        <Link href="/" className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Brand />
        </Link>

        <nav aria-label="Page sections" className="hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className={QUIET}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/login" className={QUIET}>
            Log in
          </Link>
          <Link href="/signup" className={PRIMARY}>
            Sign up
          </Link>
        </div>
      </div>
    </header>
  );
}
