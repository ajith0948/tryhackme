"use client";

import { Check, CircleCheckBig, Copy, MessageSquareQuote, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * "What you get": the features, told as you scroll. On wide screens the words scroll on the left while one sticky
 * stage on the right changes to show the feature being read. On phones each feature's picture sits under its words
 * and settles in as it scrolls into view. The pictures are drawn, not screenshots, and are hidden from screen readers:
 * the words carry the meaning.
 */

interface Feature {
  id: string;
  title: string;
  text: string;
  scene: (active: boolean) => ReactNode;
}

const FEATURES: Feature[] = [
  {
    id: "vague",
    title: "Vague words light up while you type",
    text: "Paste the client's message and words like \"modern\", \"ASAP\" or \"around 15k\" are marked before you even press Review.",
    scene: (active) => <VagueScene active={active} />,
  },
  {
    id: "proof",
    title: "Proof for every point",
    text: "Each Confirmed and Unclear point shows the client's exact words, so nobody argues later about who said what.",
    scene: (active) => <ProofScene active={active} />,
  },
  {
    id: "language",
    title: "Questions ready to send, in their language",
    text: "Copy the questions as they are, or send them in Hinglish or Tanglish with answer choices the client can just pick.",
    scene: (active) => <LanguageScene active={active} />,
  },
  {
    id: "chats",
    title: "Reads a whole WhatsApp chat",
    text: "Paste the chat and pick who the client is. What you suggested shows as \"You proposed\", and a bare \"ok\" confirms nothing.",
    scene: (active) => <ChatScene active={active} />,
  },
  {
    id: "start",
    title: "Know when to start, and get it in writing",
    text: "When nothing is left to ask, it says so, and writes a short recap for the client to reply YES to.",
    scene: (active) => <StartScene active={active} />,
  },
  {
    id: "checked",
    title: "Checked by code, not just AI",
    text: "The AI only suggests points. Our own code checks every one against the message, word for word, and throws out anything the client did not say.",
    scene: (active) => <CheckedScene active={active} />,
  },
];

export function FeatureTour() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLElement | null)[]>([]);

  // The feature in the middle of the screen is the one shown on the stage.
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const el of items.current) if (el) seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <section id="features" aria-labelledby="features-title" className="min-w-0 scroll-mt-20">
      <h2 id="features-title" className="max-w-xl text-3xl font-medium tracking-[-0.035em] text-balance text-ink sm:text-4xl">
        Everything you need before you quote
      </h2>

      <div className="mt-10 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <ol className="min-w-0">
          {FEATURES.map((feature, index) => (
            <li
              key={feature.id}
              ref={(el) => {
                items.current[index] = el;
              }}
              data-index={index}
              className="flex flex-col justify-center border-t border-hairline py-10 first:border-t-0 first:pt-0 lg:min-h-[62vh] lg:border-t-0 lg:py-0"
            >
              <h3
                className={cn(
                  "text-2xl font-medium tracking-[-0.035em] text-balance transition-colors duration-500",
                  active === index ? "text-ink" : "text-ink lg:text-muted-foreground",
                )}
              >
                {feature.title}
              </h3>
              <p className="mt-3 max-w-md text-base leading-relaxed text-ink-soft">{feature.text}</p>
              {/* Phones and tablets: the picture under its words. */}
              <Reveal className="mt-6 lg:hidden">{(shown) => <Stage>{feature.scene(shown)}</Stage>}</Reveal>
            </li>
          ))}
        </ol>

        {/* Wide screens: one stage that stays put while the words scroll past. */}
        <div aria-hidden="true" className="hidden lg:block">
          <div className="sticky top-[calc(50vh-240px)]">
            <Stage tall>
              {FEATURES.map((feature, index) => (
                <div
                  key={feature.id}
                  className={cn(
                    "absolute inset-0 grid place-items-center p-10 transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    index === active
                      ? "translate-y-0 opacity-100 blur-0"
                      : cn("pointer-events-none opacity-0 blur-[6px]", index < active ? "-translate-y-6" : "translate-y-6"),
                  )}
                >
                  <div className="w-full scale-[1.12]">{feature.scene(index === active)}</div>
                </div>
              ))}
            </Stage>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The warm backdrop each picture sits on. */
function Stage({ children, tall = false }: { children: ReactNode; tall?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-2xl bg-brand-soft ring-1 ring-hairline ring-inset",
        tall ? "h-[500px]" : "grid min-h-[340px] place-items-center p-5 sm:p-8",
      )}
    >
      {/* A faint ruled grid, like the sheet the app is set on. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(23_23_23/0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgb(23_23_23/0.035)_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className={cn("relative w-full", tall ? "h-full" : "")}>{children}</div>
    </div>
  );
}

/** Settles in once, when it first scrolls into view. Already visible without JavaScript or with reduced motion. */
function Reveal({ children, className }: { children: (shown: boolean) => ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "waiting" | "shown">("idle");
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    setState("waiting");
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setState("shown");
          seen.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className={cn(
        "transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
        state === "waiting" && "translate-y-6 opacity-0 blur-[4px]",
        className,
      )}
    >
      {children(state !== "waiting")}
    </div>
  );
}

const card = "rounded-xl bg-card shadow-panel";

function VagueScene({ active }: { active: boolean }) {
  const words: [string, boolean][] = [
    ["Need a simple, ", false],
    ["modern", true],
    [" site for our tuition centre ", false],
    ["ASAP", true],
    [". Budget ", false],
    ["around 15k", true],
    [".", false],
  ];
  let lit = 0;
  return (
    <div className="mx-auto w-full max-w-md">
      <div className={cn(card, "shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgb(1_106_113/0.1)]")}>
        <p className="px-4 pt-4 pb-3 text-[15px] leading-7 text-ink">
          {words.map(([text, vague], i) =>
            vague ? (
              <span
                key={i}
                style={{ animationDelay: `${300 + lit++ * 450}ms` }}
                className={cn("rounded-[3px] underline decoration-unclear decoration-dotted decoration-2 underline-offset-4", active ? "animate-mark" : "decoration-transparent")}
              >
                {text}
              </span>
            ) : (
              <span key={i}>{text}</span>
            ),
          )}
        </p>
        <div className="flex items-center justify-between border-t border-hairline/70 py-2 pr-2 pl-4">
          <span className="font-mono text-[11px] text-muted-foreground">74/5,000</span>
          <span className="grid size-8 place-items-center rounded-md bg-primary text-white">
            <Check className="size-3.5" />
          </span>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px] text-unclear">
        Vague words:
        {["modern", "ASAP", "around 15k"].map((w, i) => (
          <span
            key={w}
            style={{ animationDelay: `${450 + i * 450}ms` }}
            className={cn("rounded-md bg-unclear-bg px-1.5 font-medium", active && "animate-pop")}
          >
            {w}
          </span>
        ))}
      </p>
    </div>
  );
}

function ProofScene({ active }: { active: boolean }) {
  return (
    <div className="relative mx-auto h-[300px] w-full max-w-md">
      <p className="absolute top-0 right-0 w-[82%] rounded-2xl rounded-br-sm border border-hairline bg-card px-4 py-3 text-[14px] leading-6 text-ink">
        Hi! Need a website for my bakery with{" "}
        <span className="rounded-[3px] bg-confirmed-bg underline decoration-confirmed decoration-2 underline-offset-4">online ordering</span>.
        Make it{" "}
        <span className="rounded-[3px] bg-unclear-bg underline decoration-unclear decoration-dotted decoration-2 underline-offset-4">modern</span>.
      </p>
      <div
        className={cn(
          card,
          "absolute bottom-0 left-0 w-[88%] divide-y divide-hairline overflow-hidden shadow-lift",
          active && "animate-fade-up [animation-delay:200ms]",
        )}
      >
        <SceneRow tone="confirmed" title="Online ordering" tag="Feature" quote="online ordering" note="Stated in the client's own words." />
        <SceneRow tone="unclear" title="Modern" tag="Look" quote="modern" note="People can picture this differently." />
      </div>
    </div>
  );
}

function SceneRow({ tone, title, tag, quote, note }: { tone: "confirmed" | "unclear"; title: string; tag: string; quote: string; note: string }) {
  return (
    <div className="flex gap-2.5 px-4 py-3">
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full",
          tone === "confirmed" ? "bg-confirmed-bg text-confirmed" : "bg-unclear-bg text-unclear",
        )}
      >
        <Check className="size-3.5" />
      </span>
      <div className="min-w-0 space-y-0.5">
        <p className="flex items-baseline gap-2 text-[14px] font-medium tracking-[-0.01em] text-ink">
          {title}
          <span className="font-mono text-[11px] font-normal text-muted-foreground">{tag}</span>
        </p>
        <p className="-indent-[0.4em] text-[14px] text-ink">“{quote}”</p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
    </div>
  );
}

const LANGS = [
  {
    name: "English",
    q: "For online ordering, should customers pay online, pay when they get the order, or something else?",
    a: ["pay online (UPI or card)", "pay when they get the order", "both"],
  },
  {
    name: "Hinglish",
    q: "Online order mein customers kaise pay karenge: online, order milne par, ya kuch aur?",
    a: ["online pay (UPI ya card)", "order milne par pay", "dono"],
  },
  {
    name: "Tanglish",
    q: "Online order-la customers eppadi pay pannuvaanga: online-a, order vandhappuram-a, illa vera edhavadhu?",
    a: ["online pay (UPI illa card)", "order vandhappuram pay", "rendum"],
  },
];

function LanguageScene({ active }: { active: boolean }) {
  const [lang, setLang] = useState(0);
  useEffect(() => {
    if (!active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setLang((l) => (l + 1) % LANGS.length), 2400);
    return () => window.clearInterval(id);
  }, [active]);
  const now = LANGS[lang];
  return (
    <div className={cn(card, "mx-auto w-full max-w-md p-4")}>
      <div className="inline-flex gap-1 rounded-lg bg-panel p-1">
        {LANGS.map((l, i) => (
          <span
            key={l.name}
            className={cn(
              "rounded-md px-3 py-1 text-[13px] font-medium transition-colors duration-300",
              i === lang ? "bg-card text-brand shadow-panel" : "text-muted-foreground",
            )}
          >
            {l.name}
          </span>
        ))}
      </div>
      <div key={lang} className="mt-4 animate-fade-in rounded-lg border border-hairline bg-paper p-3.5 text-[14px] leading-6 text-ink">
        <p>
          <span className="font-mono text-[11px] text-muted-foreground">1</span> {now.q}
        </p>
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {now.a.map((choice, i) => (
            <li key={choice} className="rounded-full border border-hairline bg-card px-2.5 py-0.5 text-[13px] text-ink-soft">
              <span className="font-mono text-[11px] text-muted-foreground">{String.fromCharCode(65 + i)}</span> {choice}
            </li>
          ))}
        </ul>
      </div>
      <span className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3.5 text-[13px] font-medium text-white">
        <Copy className="size-3.5" />
        Copy questions
      </span>
    </div>
  );
}

function ChatScene({ active }: { active: boolean }) {
  const lines: [string, string, boolean][] = [
    ["Meena", "Need a website for my bakery before Diwali.", false],
    ["Ravi", "Sure. 5 pages for 20,000 rupees?", true],
    ["Meena", "ok", false],
  ];
  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <div className="space-y-2">
        {lines.map(([who, text, mine], i) => (
          <p
            key={i}
            style={{ animationDelay: `${i * 220}ms` }}
            className={cn(
              "w-fit max-w-[80%] rounded-2xl px-3.5 py-2 text-[14px] leading-5",
              mine ? "ml-auto rounded-br-sm bg-ink text-white" : "rounded-bl-sm border border-hairline bg-card text-ink",
              active && "animate-fade-up",
            )}
          >
            <span className={cn("block text-[11px] font-medium", mine ? "text-white/60" : "text-muted-foreground")}>
              {who}
              {mine ? " (you)" : ""}
            </span>
            {text}
          </p>
        ))}
      </div>
      <div className={cn(card, "overflow-hidden", active && "animate-fade-up [animation-delay:700ms]")}>
        <p className="flex items-center gap-2 border-b border-hairline px-4 py-2.5 text-[13px] font-medium text-ink">
          <MessageSquareQuote className="size-4 text-brand" />
          You proposed
        </p>
        {["5 pages", "20,000 rupees"].map((p) => (
          <p key={p} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px] text-ink">
            {p}
            <span className="rounded-md bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear">Not confirmed by the client</span>
          </p>
        ))}
      </div>
    </div>
  );
}

function StartScene({ active }: { active: boolean }) {
  return (
    <div className={cn(card, "mx-auto w-full max-w-md p-4")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-confirmed-bg text-confirmed", active && "animate-pop")}>
          <CircleCheckBig className="size-5" />
        </span>
        <div>
          <p className="text-lg font-medium tracking-[-0.035em] text-confirmed">You&apos;re good to go</p>
          <p className="text-[13px] text-ink-soft">Nothing is left to ask. Send the recap and start.</p>
        </div>
      </div>
      <div className="mt-4 border-t border-hairline pt-4">
        <p className="text-[13px] font-medium text-ink">Get it in writing</p>
        <pre className="mt-2 rounded-lg border border-hairline bg-paper p-3 font-sans text-[13px] leading-5 whitespace-pre-wrap text-ink">
          {"Hi! Before I start, here is what we have agreed:\n- Deliverable: Website\n- Features: Online ordering\n- Deadline: 25 October\n\nPlease reply YES if this is all correct."}
        </pre>
        <span className="mt-3 inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3.5 text-[13px] font-medium text-white">
          <Copy className="size-3.5" />
          Copy recap
        </span>
      </div>
    </div>
  );
}

function CheckedScene({ active }: { active: boolean }) {
  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      <div className={cn(card, "flex items-start gap-2.5 px-4 py-3 text-[14px] text-ink")}>
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-confirmed" />
        <span>
          Checked by code
          <span className="mt-0.5 block font-mono text-[12px] text-ink-soft">AI proposed 9 · 8 verified · 1 rejected</span>
        </span>
      </div>
      <div className={cn(card, "space-y-2 p-4", active && "animate-fade-up [animation-delay:250ms]")}>
        <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
          <X className="size-3.5 text-destructive" />
          Rejected
        </p>
        <div className="rounded-md bg-paper px-3 py-2 text-[13px] shadow-panel">
          <p className="font-medium text-ink">
            Payment gateway <span className="font-normal text-muted-foreground">“Razorpay integration”</span>
          </p>
          <p className="text-muted-foreground">These words are not in the message.</p>
        </div>
      </div>
    </div>
  );
}
