"use client";

import { ArrowUp, Check, Circle, CircleAlert, CircleQuestionMark, Copy, FileCheck2, Pause, Play, Plus, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The landing page's product demo: a drawn copy of the app that types a client's message, presses Review, shows the
 * result and walks through it, on a loop. Everything is drawn from one clock (`t`, in milliseconds), so a step button
 * can jump to any moment and Pause freezes the frame. With reduced motion it starts paused on the finished result.
 * The words are an example, worked out the way the app sorts them; nothing here calls the AI.
 */

const MESSAGE =
  "Hi! I need a website for my bakery with online ordering. Something modern, before Diwali if possible. I'll send the photos. Budget around 25k.";

type Tone = "confirmed" | "unclear";
const MARKS: { words: string; tone: Tone }[] = [
  { words: "website", tone: "confirmed" },
  { words: "online ordering", tone: "confirmed" },
  { words: "modern", tone: "unclear" },
  { words: "before Diwali", tone: "unclear" },
  { words: "I'll send the photos", tone: "confirmed" },
  { words: "around 25k", tone: "unclear" },
];
const VAGUE = ["modern", "before Diwali", "around 25k"];

const POINTS = {
  confirmed: [
    { title: "Website", tag: "Deliverable", quote: "website" },
    { title: "Online ordering", tag: "Feature", quote: "online ordering" },
    { title: "I'll send the photos", tag: "Responsibility", quote: "I'll send the photos" },
  ],
  unclear: [
    { title: "Before Diwali", tag: "Date", quote: "before Diwali", why: "No exact date given." },
    { title: "Modern", tag: "Look", quote: "modern", why: "People can picture this differently." },
    { title: "Around 25k", tag: "Constraint", quote: "around 25k", why: "No exact amount given." },
  ],
  missing: ["How customers pay for orders", "Delivery or pickup", "Who keeps prices up to date", "Domain and hosting"],
};
const QUESTIONS = [
  "For online ordering, should customers pay online, pay when they get the order, or something else? And will you deliver, offer pickup, or both?",
  'You said "before Diwali". What date do you need it by, and is that date fixed?',
  "Who will keep the items and prices up to date after launch?",
  'You said "modern". What do you mean by that? Links to two or three examples you like would help.',
];
const COUNTS = { confirmed: POINTS.confirmed.length, unclear: POINTS.unclear.length, missing: POINTS.missing.length };

// The clock, in milliseconds from the start of the loop.
const T = {
  typeFrom: 700,
  typeTo: 3700,
  press: 4300,
  loadTo: 5700,
  walk: 7900, // scroll to the points
  spotlight: 9400, // scroll to Unclear, point at a quote
  tabs: 11000, // back up to the tabs
  tabClick: 12100,
  copyClick: 14300,
  end: 18800,
};
const LOOP = T.end;

const STEPS = [
  { label: "Paste the message", from: 0, to: T.press },
  { label: "Review it", from: T.press, to: T.walk },
  { label: "See what is clear", from: T.walk, to: T.tabs },
  { label: "Send the questions", from: T.tabs, to: T.end },
] as const;

const ease = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

type Target = "send" | "tab" | "copy" | null;

export function ProductDemo() {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const sendRef = useRef<HTMLSpanElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLSpanElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const pointsRef = useRef<HTMLDivElement>(null);
  const unclearRef = useRef<HTMLDivElement>(null);
  const clock = useRef(0);

  // Reduced motion: no autoplay, and the first frame shown is the finished result.
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = requestAnimationFrame(() => {
      setPlaying(false);
      clock.current = T.spotlight + 400;
      setT(clock.current);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // Only run while the demo is on screen.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    let raf = 0;
    let last = performance.now();
    let shown = 0;
    const tick = (now: number) => {
      clock.current = (clock.current + Math.min(now - last, 100)) % LOOP;
      last = now;
      // About 30 frames a second is plenty for this, and halves the work.
      if (now - shown > 32) {
        shown = now;
        setT(clock.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, inView]);

  const jump = useCallback((to: number) => {
    clock.current = to;
    setT(to);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, []);

  // What is on screen at this moment.
  const typed = t < T.typeFrom ? 0 : Math.round(MESSAGE.length * ease((t - T.typeFrom) / (T.typeTo - T.typeFrom)));
  const composing = t < T.press + 250;
  const pressed = t >= T.press && t < T.press + 180;
  const loading = !composing && t < T.loadTo;
  const result = t >= T.loadTo;
  const questionsTab = t >= T.tabClick + 120;
  const copied = t >= T.copyClick + 120;
  const count = (n: number) => (result ? Math.round(n * ease((t - T.loadTo - 300) / 800)) : 0);
  const spotlight = t >= T.spotlight + 500 && t < T.tabs;
  const target: Target =
    t >= T.press - 650 && t < T.press + 400 ? "send" : t >= T.tabClick - 700 && t < T.tabClick + 500 ? "tab" : t >= T.copyClick - 700 && t < T.end - 1500 ? "copy" : null;
  const clicking = (t >= T.tabClick && t < T.tabClick + 180) || (t >= T.copyClick && t < T.copyClick + 180);
  const fadingOut = t > LOOP - 500;

  // How far the result column is scrolled.
  const [offsets, setOffsets] = useState({ points: 0, unclear: 0, tabs: 0 });
  useLayoutEffect(() => {
    if (!result || !column.current) return;
    const measure = () => {
      const max = Math.max(0, (column.current?.scrollHeight ?? 0) - (stage.current?.clientHeight ?? 0) + 24);
      const at = (el: HTMLElement | null) => Math.min(max, Math.max(0, (el?.offsetTop ?? 0) - 20));
      setOffsets({ points: at(pointsRef.current), unclear: at(unclearRef.current), tabs: at(tabsRef.current) });
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(column.current);
    return () => sizes.disconnect();
  }, [result, questionsTab]);
  const scroll = !result ? 0 : t >= T.tabs ? offsets.tabs : t >= T.spotlight ? offsets.unclear : t >= T.walk ? offsets.points : 0;

  // The pointer goes to whatever is about to be pressed. Measured once the column has stopped moving.
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!target) return;
    const el = { send: sendRef, tab: tabRef, copy: copyRef }[target].current;
    const box = stage.current;
    if (!el || !box) return;
    // Measured again every few frames, so the pointer follows a target that is still scrolling into place.
    const place = () => {
      const a = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      setPointer({ x: a.left - b.left + a.width * 0.55, y: a.top - b.top + a.height * 0.6 });
    };
    const first = window.setTimeout(place, 60);
    const again = window.setInterval(place, 150);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
    };
  }, [target, scroll]);

  const step = STEPS.findIndex((s) => t >= s.from && t < s.to);

  return (
    <figure aria-label="A short demo of BriefReady" className="min-w-0">
      <div
        ref={frame}
        aria-hidden="true"
        className="relative overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_rgb(23_23_23/0.08),0_24px_48px_-24px_rgb(23_23_23/0.18)]"
      >
        {/* Window bar */}
        <div className="flex h-10 items-center gap-2 border-b border-hairline bg-paper px-4">
          <span className="grid size-5 place-items-center rounded-[5px] bg-brand text-white">
            <FileCheck2 className="size-3" strokeWidth={2.4} />
          </span>
          <span className="text-[13px] font-medium tracking-[-0.02em] text-ink">BriefReady</span>
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">/app</span>
        </div>

        <div className="flex h-[540px] sm:h-[560px]">
          {/* Sidebar */}
          <div className="hidden w-52 shrink-0 flex-col border-r border-hairline bg-panel p-3 md:flex">
            <span className="flex h-9 items-center gap-2 rounded-md bg-card px-2.5 text-[13px] font-medium text-ink shadow-panel">
              <Plus className="size-3.5" />
              New chat
            </span>
            <span className="mt-4 px-1 text-xs text-muted-foreground">Chats</span>
            <span
              className={cn(
                "mt-1.5 rounded-md px-2.5 py-2 transition-all duration-500",
                result ? "bg-teal-wash opacity-100" : "translate-y-1 opacity-0",
              )}
            >
              <span className="block truncate text-[13px] font-medium text-brand">Hi! I need a website for my…</span>
              <span className="block text-xs text-muted-foreground">{QUESTIONS.length} questions to ask</span>
            </span>
          </div>

          {/* Main */}
          <div ref={stage} className="relative min-w-0 flex-1 overflow-hidden bg-background">
            <div className={cn("absolute inset-0 transition-opacity duration-500", fadingOut && "opacity-0")}>
              {/* Compose */}
              <div
                className={cn(
                  "absolute inset-0 flex flex-col justify-center px-5 transition-all duration-300 ease-out sm:px-10",
                  composing ? "opacity-100" : "pointer-events-none -translate-y-6 opacity-0 blur-[2px]",
                )}
              >
                <p className="text-center text-[1.4rem] font-medium tracking-[-0.04em] text-ink sm:text-[1.75rem]">What did your client say?</p>
                <div className="mx-auto mt-5 w-full max-w-xl rounded-xl bg-card shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgb(1_106_113/0.1)]">
                  <p className="min-h-28 px-4 pt-4 pb-2 text-[14px] leading-6 text-ink sm:text-[15px]">
                    {typed === 0 ? (
                      <span className="text-muted-foreground">Paste your client&apos;s message here</span>
                    ) : (
                      MESSAGE.slice(0, typed)
                    )}
                    <span className="ml-px inline-block h-[1.05em] w-[1.5px] translate-y-[3px] animate-blink bg-brand" />
                  </p>
                  <div className="flex items-center justify-between border-t border-hairline/70 py-2 pr-2 pl-4">
                    <span className="font-mono text-[11px] text-muted-foreground">{typed}/5,000</span>
                    <span
                      ref={sendRef}
                      className={cn(
                        "grid size-9 place-items-center rounded-md bg-primary text-white transition-transform duration-150",
                        typed < MESSAGE.length && "opacity-40",
                        pressed && "scale-90",
                      )}
                    >
                      <ArrowUp className="size-4" />
                    </span>
                  </div>
                </div>
                <p className="mx-auto mt-3 flex h-6 w-full max-w-xl flex-wrap items-center gap-1.5 text-[13px] text-unclear">
                  {VAGUE.some((w) => MESSAGE.slice(0, typed).includes(w)) && <span>Vague words:</span>}
                  {VAGUE.filter((w) => MESSAGE.slice(0, typed).includes(w)).map((w) => (
                    <span key={w} className="animate-pop rounded-md bg-unclear-bg px-1.5 font-medium">
                      {w}
                    </span>
                  ))}
                </p>
              </div>

              {/* Loading */}
              <div
                className={cn(
                  "absolute inset-x-5 top-8 transition-all sm:inset-x-10",
                  loading ? "opacity-100 delay-200 duration-500" : "pointer-events-none translate-y-3 opacity-0 duration-300",
                )}
              >
                <Bubble>{MESSAGE}</Bubble>
                <div className="mt-5 rounded-xl bg-card p-4 shadow-panel">
                  <p className="flex items-center gap-2 text-[13px] font-medium text-ink">
                    <span className="size-3.5 animate-spin rounded-full border-2 border-hairline border-t-brand" />
                    Reading the message…
                  </p>
                  {["w-11/12", "w-3/4", "w-5/6"].map((w) => (
                    <span
                      key={w}
                      className={`mt-3 block h-7 animate-shimmer rounded-md bg-[linear-gradient(90deg,#efede8_25%,#f8f7f4_50%,#efede8_75%)] bg-[length:200%_100%] ${w}`}
                    />
                  ))}
                </div>
              </div>

              {/* Result */}
              <div
                className={cn(
                  "absolute inset-0 transition-opacity duration-500",
                  result ? "opacity-100" : "pointer-events-none opacity-0",
                )}
              >
                <div
                  ref={column}
                  style={{ transform: `translateY(${-scroll}px)` }}
                  className="space-y-4 px-5 pt-6 pb-10 transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10"
                >
                  <Bubble>
                    <Marked text={MESSAGE} on={result} t={t - T.loadTo} />
                  </Bubble>

                  <div className="rounded-xl bg-card p-4 shadow-panel">
                    <div className="flex items-start gap-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-unclear-bg text-unclear">
                        <CircleAlert className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-base font-medium tracking-[-0.03em] text-unclear">Not ready yet</p>
                        <p className="text-[13px] leading-5 text-ink-soft">
                          Ask these {QUESTIONS.length} questions first. When the client answers, paste their reply.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-xl bg-card shadow-panel">
                    {(
                      [
                        ["Confirmed", COUNTS.confirmed, Check, "text-confirmed"],
                        ["Unclear", COUNTS.unclear, CircleQuestionMark, "text-unclear"],
                        ["Missing", COUNTS.missing, Circle, "text-missing"],
                      ] as const
                    ).map(([word, n, Icon, tone]) => (
                      <div key={word} className="px-3 py-3 sm:px-4">
                        <span className={cn("flex items-center gap-1 text-xs font-medium sm:text-[13px]", tone)}>
                          <Icon className="size-3.5" />
                          {word}
                        </span>
                        <span className="mt-1.5 block text-[1.6rem] leading-none font-medium tracking-[-0.05em] text-ink tabular-nums">
                          {count(n)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-[13px] text-ink">
                    <ShieldCheck className="size-3.5 shrink-0 text-confirmed" />
                    <span className="shrink-0 whitespace-nowrap">Checked by code:</span>
                    <span className="truncate font-mono text-[11px] text-ink-soft">AI proposed 6 · 6 verified · 0 rejected</span>
                  </p>

                  <div ref={tabsRef} className="flex border-b border-hairline text-[13px]">
                    {["Review", "Brief", "Questions"].map((name) => {
                      const active = name === (questionsTab ? "Questions" : "Review");
                      return (
                        <span
                          key={name}
                          ref={name === "Questions" ? tabRef : undefined}
                          className={cn(
                            "relative flex-1 py-2.5 text-center transition-colors",
                            active ? "text-brand" : "text-muted-foreground",
                          )}
                        >
                          {name}
                          {name === "Questions" && (
                            <span className="ml-1.5 rounded bg-panel px-1 font-mono text-[11px] text-ink-soft">{QUESTIONS.length}</span>
                          )}
                          <span
                            className={cn(
                              "absolute inset-x-0 -bottom-px h-0.5 origin-center bg-brand transition-transform duration-300",
                              active ? "scale-x-100" : "scale-x-0",
                            )}
                          />
                        </span>
                      );
                    })}
                  </div>

                  {!questionsTab ? (
                    <div ref={pointsRef} className="space-y-4">
                      <Group icon={Check} word="Confirmed" n={COUNTS.confirmed} tone="text-confirmed">
                        {POINTS.confirmed.map((p) => (
                          <Row key={p.title} icon={Check} chip="bg-confirmed-bg text-confirmed" title={p.title} tag={p.tag} quote={p.quote}>
                            Stated in the client&apos;s own words.
                          </Row>
                        ))}
                      </Group>
                      <div ref={unclearRef}>
                        <Group icon={CircleQuestionMark} word="Unclear" n={COUNTS.unclear} tone="text-unclear">
                          {POINTS.unclear.map((p, i) => (
                            <Row
                              key={p.title}
                              icon={CircleQuestionMark}
                              chip="bg-unclear-bg text-unclear"
                              title={p.title}
                              tag={p.tag}
                              quote={p.quote}
                              lit={spotlight && i === 0}
                            >
                              {p.why}
                            </Row>
                          ))}
                        </Group>
                      </div>
                      <Group icon={Circle} word="Missing" n={COUNTS.missing} tone="text-missing">
                        {POINTS.missing.map((title) => (
                          <Row key={title} icon={Circle} chip="bg-missing-bg text-missing" title={title}>
                            Not mentioned in the message.
                          </Row>
                        ))}
                      </Group>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <span
                        ref={copyRef}
                        className={cn(
                          "inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-medium text-white transition-colors duration-300",
                          copied ? "bg-confirmed" : "bg-primary",
                          t >= T.copyClick && t < T.copyClick + 180 && "scale-95",
                        )}
                      >
                        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                        {copied ? "Copied" : "Copy questions"}
                      </span>
                      <ol className="divide-y divide-hairline overflow-hidden rounded-xl bg-card shadow-panel">
                        {QUESTIONS.map((q, i) => (
                          <li
                            key={q}
                            style={{ animationDelay: `${i * 90}ms` }}
                            className="flex animate-fade-up gap-3 px-3.5 py-3 text-[13px] leading-5 text-ink"
                          >
                            <span className="w-4 shrink-0 pt-px text-right font-mono text-[11px] text-muted-foreground">{i + 1}</span>
                            {q}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>

              {/* The note that points at a quote */}
              <span
                className={cn(
                  "absolute right-5 bottom-6 max-w-56 rounded-lg bg-ink px-3 py-2 text-[12px] leading-4 text-white shadow-lift transition-all duration-500 sm:right-10",
                  spotlight ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
                )}
              >
                Every Confirmed and Unclear point quotes the client&apos;s exact words.
              </span>

              {/* Copied toast */}
              <span
                className={cn(
                  "absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-ink px-3.5 py-2 text-[12px] whitespace-nowrap text-white shadow-lift transition-all duration-500",
                  copied && t < T.end - 900 ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
                )}
              >
                <Check className="size-3.5 text-[#8fd19e]" />
                {QUESTIONS.length} questions copied. Paste them to your client.
              </span>
            </div>

            {/* Pointer */}
            <svg
              viewBox="0 0 16 20"
              className={cn(
                "pointer-events-none absolute size-5 drop-shadow-[0_1px_1px_rgb(0_0_0/0.25)] transition-[left,top,opacity,scale] duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                target && pointer ? "opacity-100" : "opacity-0",
                clicking || pressed ? "scale-90" : "scale-100",
              )}
              style={{ left: pointer?.x ?? "85%", top: pointer?.y ?? "85%" }}
            >
              <path d="M1 1 L1 16 L5 12 L8 19 L10.5 18 L7.5 11 L13 11 Z" fill="#171717" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      {/* Steps: what the demo is showing now. Each one jumps there. */}
      <figcaption className="mt-4 flex items-start gap-3">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={!playing}
          aria-label={playing ? "Pause the demo" : "Play the demo"}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-ink-soft outline-none transition-colors hover:bg-brand-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        >
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
        <ol className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          {STEPS.map((s, i) => {
            const fill = t >= s.to ? 1 : t <= s.from ? 0 : (t - s.from) / (s.to - s.from);
            return (
              <li key={s.label} className="min-w-0">
                <button
                  type="button"
                  onClick={() => jump(s.from + 1)}
                  aria-current={i === step ? "step" : undefined}
                  className="group w-full rounded-md pt-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block h-0.5 overflow-hidden rounded-full bg-hairline">
                    <span className="block h-full origin-left bg-brand" style={{ transform: `scaleX(${fill})` }} />
                  </span>
                  <span
                    className={cn(
                      "mt-2 block text-[13px] leading-5 transition-colors",
                      i === step ? "font-medium text-ink" : "text-muted-foreground group-hover:text-ink",
                    )}
                  >
                    {s.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </figcaption>
    </figure>
  );
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm border border-hairline bg-brand-soft px-4 py-3 text-[13px] leading-6 text-ink sm:text-[14px]">
      {children}
    </p>
  );
}

/** The message with the client's words marked, appearing one after another. */
function Marked({ text, on, t }: { text: string; on: boolean; t: number }) {
  const parts: ReactNode[] = [];
  let rest = text;
  let key = 0;
  MARKS.forEach((mark, i) => {
    const at = rest.indexOf(mark.words);
    if (at < 0) return;
    parts.push(rest.slice(0, at));
    const lit = on && t > 400 + i * 160;
    parts.push(
      <span
        key={key++}
        className={cn(
          "rounded-[3px] underline decoration-2 underline-offset-4 transition-colors duration-500",
          mark.tone === "confirmed" ? "decoration-confirmed" : "decoration-unclear decoration-dotted",
          lit ? (mark.tone === "confirmed" ? "bg-confirmed-bg" : "bg-unclear-bg") : "decoration-transparent",
        )}
      >
        {mark.words}
      </span>,
    );
    rest = rest.slice(at + mark.words.length);
  });
  parts.push(rest);
  return <>{parts}</>;
}

function Group({
  icon: Icon,
  word,
  n,
  tone,
  children,
}: {
  icon: typeof Check;
  word: string;
  n: number;
  tone: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className={cn("mb-2 flex items-center gap-1.5 text-[13px] font-medium", tone)}>
        <Icon className="size-3.5" />
        {word}
        <span className="rounded bg-panel px-1 font-mono text-[11px] text-ink-soft">{n}</span>
      </p>
      <div className="divide-y divide-hairline overflow-hidden rounded-xl bg-card shadow-panel">{children}</div>
    </div>
  );
}

function Row({
  icon: Icon,
  chip,
  title,
  tag,
  quote,
  lit = false,
  children,
}: {
  icon: typeof Check;
  chip: string;
  title: string;
  tag?: string;
  quote?: string;
  lit?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex gap-2.5 px-3.5 py-3 transition-colors duration-500", lit && "bg-teal-wash")}>
      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", chip)}>
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] font-medium tracking-[-0.01em] text-ink">
          {title}
          {tag && <span className="font-mono text-[11px] font-normal text-muted-foreground">{tag}</span>}
        </p>
        {quote && (
          <p
            className={cn(
              "-indent-[0.4em] text-[13px] leading-5 text-ink transition-shadow duration-500",
              lit && "rounded-sm shadow-[0_0_0_3px_var(--color-teal-wash),0_0_0_4px_var(--color-brand)]",
            )}
          >
            “{quote}”
          </p>
        )}
        <p className="text-xs leading-4 text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}
