import type { ReactNode } from "react";
import {
  Activity,
  Bot,
  Building2,
  CircleCheck,
  Clock,
  Cloud,
  Database,
  Eye,
  Gauge,
  Globe,
  Laptop,
  Layers,
  Monitor,
  Rocket,
  Server,
  ShieldCheck,
  Sparkles,
  User,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

/**
 * Section 5: the system picture, built in HTML and Tailwind. Words and status from docs/ABOUT-PAGE.md.
 * Laptop (xl and up, 1280px): five columns, as in the picture. Below that: one column. The arrows there are only the
 * ones the picture has, so no arrow says something the picture does not.
 */

export interface ArchitectureProps {
  accountsOn: boolean;
  redisOn: boolean;
}

/**
 * Where a status comes from. "none": no status mark. "today" and "planned" are fixed.
 * "accounts" and "redis" follow the switches.
 */
type Source = "none" | "today" | "planned" | "accounts" | "redis";

const TONE = {
  blue: "border-[#a9c6f2] bg-[#e3eeff]",
  purple: "border-[#c3b2f0] bg-[#ede6ff]",
  green: "border-[#9ad9ae] bg-[#dff7e6]",
  violet: "border-[#b3aee8] bg-[#e6e4fb]",
  red: "border-[#f2a6a6] bg-[#ffe1e1]",
  yellow: "border-[#e8cf5a] bg-[#fff3b8]",
  teal: "border-[#8fd6cf] bg-[#d9f5f3]",
} as const;

type Tone = keyof typeof TONE;

// The coloured icon of each box, as in the picture.
const ICON: Record<Tone, string> = {
  blue: "text-[#1d4f9e]",
  purple: "text-[#5b3fb5]",
  green: "text-[#1d6f3f]",
  violet: "text-[#31648c]",
  red: "text-[#b42318]",
  yellow: "text-[#9a5b00]",
  teal: "text-[#0f766e]",
};

// Dashed boxes have a border colour of their own. Without this, the dashed style and the solid colour fight.
const DASHED: Partial<Record<Tone, string>> = {
  green: "border-dashed border-[#3f9b5f] bg-[#dff7e6]",
  purple: "border-dashed border-[#8466c9] bg-[#ede6ff]",
};

interface Line {
  text: string;
  source: Source;
}

// The lines inside the three bottom boxes. Each line has its own status.
const SECURITY: Line[] = [
  { text: "JWT login", source: "accounts" },
  { text: "Encrypted chats", source: "accounts" },
  { text: "Rate limiting", source: "today" },
  { text: "Roles and access control", source: "planned" },
];

const DEVOPS: Line[] = [
  { text: "Automatic deploys from GitHub", source: "today" },
  { text: "Scales by itself on Vercel", source: "today" },
  { text: "Docker", source: "planned" },
  { text: "GitHub Actions", source: "planned" },
  { text: "AWS", source: "planned" },
];

const OBSERVABILITY: Line[] = [
  { text: "Prometheus + Grafana", source: "planned" },
  { text: "Structured logging", source: "planned" },
  { text: "Distributed tracing", source: "planned" },
  { text: "Health checks", source: "planned" },
];

const KEY_FEATURES = [
  "AI-powered requirement analysis",
  "Clear confirmed vs unclear items",
  "Deliverables checklist",
  "Prioritised questions",
];

const FRONTEND_TICKS = ["Paste request", "View analysis", "Edit and copy brief"];

const BACKEND_TILES = ["Request", "Analysis", "Requirement", "Evidence", "Brief", "Question", "Validation", "User"];

const USERS = [
  { icon: Laptop, text: "Freelancers" },
  { icon: UsersRound, text: "Small teams" },
  { icon: Building2, text: "Clients" },
];

/** Resolves a source to a status: true = Working today, false = Planned, null = no mark. */
function resolve(source: Source, accountsOn: boolean, redisOn: boolean): boolean | null {
  if (source === "none") return null;
  if (source === "today") return true;
  if (source === "planned") return false;
  if (source === "accounts") return accountsOn;
  return redisOn;
}

/** The planned badge: a grey clock with the word, so the state is never shown by colour alone. */
function PlannedBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-missing/30 bg-white px-1.5 py-0.5 text-sm font-semibold text-missing">
      <Clock aria-hidden="true" className="size-3.5" />
      Planned
    </span>
  );
}

/** A solid green tick with screen-reader text for "Working today". */
function WorkingMark() {
  return (
    <span className="inline-flex shrink-0 items-center">
      <CircleCheck aria-hidden="true" className="size-5 fill-confirmed text-white" />
      <span className="sr-only">Working today</span>
    </span>
  );
}

interface BlockProps {
  title: string;
  icon: LucideIcon;
  tone: Tone;
  status: boolean | null;
  dashed?: boolean;
  /** The four narrow data boxes: a smaller title and less padding, so "OpenTelemetry" fits. */
  small?: boolean;
  className?: string;
  children?: ReactNode;
}

function BlockTitle({ title, small }: { title: string; small: boolean }) {
  return <h3 className={`min-w-0 ${small ? "text-sm" : "text-base"} leading-snug font-bold break-words`}>{title}</h3>;
}

/** One box of the picture: pale fill, 1px border, navy text, and a status mark. */
function Block({ title, icon: Icon, tone, status, dashed = false, small = false, className = "", children }: BlockProps) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-2xl border text-[#12284c] shadow-panel ${(dashed && DASHED[tone]) || TONE[tone]} ${small ? "p-3" : "p-4"} ${className}`}
    >
      <div className="flex flex-col-reverse gap-2">
        {/* The title comes first for screen readers, and is drawn under the icon. */}
        <BlockTitle title={title} small={small} />
        <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-1">
          <Icon aria-hidden="true" className={`${small ? "size-5" : "size-6"} ${ICON[tone]}`} />
          {status === true && <WorkingMark />}
          {status === false && <PlannedBadge />}
        </div>
      </div>
      {children}
    </div>
  );
}

/** One line in a box: a green tick for Working today, a grey clock for Planned, as in the legend. */
function LineItem({ text, status }: { text: string; status: boolean | null }) {
  return (
    <li className="flex min-w-0 items-start gap-2 text-sm leading-snug">
      {status === true && (
        <>
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 fill-confirmed text-white" />
          <span className="sr-only">Working today: </span>
        </>
      )}
      {status === false && (
        <>
          <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-missing" />
          <span className="sr-only">Planned: </span>
        </>
      )}
      <span className={`min-w-0 ${status === false ? "text-missing" : ""}`}>{text}</span>
    </li>
  );
}

/** A plain tick list (Frontend, Key features). These ticks are decoration, not a status. */
function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="mt-1 space-y-1.5 text-sm">
      {items.map((item) => (
        <li key={item} className="flex min-w-0 items-start gap-2">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 fill-confirmed text-white" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

const LINE = { fill: "none", stroke: "#12284c", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A short arrow between two blocks, one above the other. Decorative. */
function DownArrow({
  heads = "end",
  dashed = false,
  className = "h-7",
}: {
  heads?: "start" | "end" | "both";
  dashed?: boolean;
  /** The height. Set it when the row it sits in is taller, so the arrow touches both boxes. */
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 28"
      preserveAspectRatio="none"
      className={`${className} w-3 overflow-visible`}
      {...LINE}
    >
      <path d="M6 1 V27" strokeDasharray={dashed ? "4 3" : undefined} />
      {heads !== "start" && <path d="M1 21 L6 27 L11 21" />}
      {heads !== "end" && <path d="M1 7 L6 1 L11 7" />}
    </svg>
  );
}

/** A two-way arrow that fills the space between two blocks side by side. The inner <svg>s keep the heads in shape. */
function SideArrow({ dashed = false }: { dashed?: boolean }) {
  return (
    <svg aria-hidden="true" className="h-3 w-full overflow-visible" {...LINE}>
      <line x1="2" y1="6" x2="100%" y2="6" strokeDasharray={dashed ? "4 3" : undefined} />
      <path d="M8 1 L2 6 L8 11" />
      <svg x="100%" className="overflow-visible">
        <path d="M-8 1 L-2 6 L-8 11" />
      </svg>
    </svg>
  );
}

/**
 * One line that splits into an arrow for each box below it (laptop only). `to` and `from` are percentages of the
 * width, so it fits any screen. `from` is where the line joins the block above.
 */
function SplitArrow({ to, from }: { to: number[]; from?: number }) {
  return (
    <svg aria-hidden="true" className="h-9 w-full overflow-visible" {...LINE}>
      <line x1={`${to[0]}%`} y1="16" x2={`${to[to.length - 1]}%`} y2="16" />
      {from !== undefined && (
        <svg x={`${from}%`} className="overflow-visible">
          <path d="M0 16 V1 M-5 7 L0 1 L5 7" />
        </svg>
      )}
      {to.map((x) => (
        <svg key={x} x={`${x}%`} className="overflow-visible">
          <path d="M0 16 V35 M-5 29 L0 35 L5 29" />
        </svg>
      ))}
    </svg>
  );
}

// Laptop: the side columns are as narrow as their words allow, and Backend takes the rest. At 1280px, the narrowest
// laptop layout, that leaves it about 430px, enough for four tiles in a row. The wide screen gives the boxes more room.
const LAPTOP_COLUMNS = "xl:grid-cols-[176px_80px_minmax(0,1fr)_32px_140px] 2xl:grid-cols-[240px_88px_minmax(0,1fr)_40px_168px]";

export function Architecture({ accountsOn, redisOn }: ArchitectureProps) {
  const userTileOn = accountsOn;
  return (
    <section aria-labelledby="architecture-title" id="system-architecture" className="min-w-0 motion-safe:animate-fade-up">
      <div className="mx-auto w-fit max-w-full rounded-2xl bg-[#12284c] px-6 py-3 text-white shadow-panel">
        <h2 id="architecture-title" className="flex items-center gap-3 text-lg font-bold md:text-xl">
          <Rocket aria-hidden="true" className="size-6 shrink-0 text-[#ffd34d]" />
          BriefReady – System Architecture
        </h2>
      </div>
      <p className="mt-3 text-center text-base text-[#12284c] italic">Turn project requests into clear, actionable briefs</p>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-ink">
        <span className="inline-flex items-center gap-2">
          <CircleCheck aria-hidden="true" className="size-5 fill-confirmed text-white" />
          Working today
        </span>
        <span className="inline-flex items-center gap-2">
          <Clock aria-hidden="true" className="size-5 text-missing" />
          Planned
        </span>
      </p>

      <div className={`mt-6 grid min-w-0 gap-3 rounded-2xl border bg-card p-4 shadow-panel md:p-6 xl:gap-0 xl:p-4 2xl:p-6 ${LAPTOP_COLUMNS}`}>
        {/* Row 1: Users (full width) */}
        <Block title="Users" icon={User} tone="blue" status={true} className="xl:col-span-5">
          <ul className="mt-1 grid gap-3 sm:grid-cols-3">
            {USERS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2 text-sm font-semibold">
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {text}
              </li>
            ))}
          </ul>
        </Block>

        {/* Arrow from Users down to the CDN */}
        <div className="flex justify-center xl:col-start-1">
          <DownArrow />
        </div>

        {/* Row 2: CDN + load balancer (full width) */}
        <Block title="CDN + load balancer" icon={Globe} tone="purple" status={true} className="xl:col-span-5">
          <p className="text-sm">Today: Vercel&apos;s network. Planned: our own Nginx.</p>
        </Block>

        <div className="flex justify-center xl:col-start-1">
          <DownArrow />
        </div>

        {/* Row 3: Frontend | HTTPS / REST API | Backend | dashed | External AI */}
        <Block title="Frontend" icon={Monitor} tone="blue" status={true} className="xl:col-start-1">
          <p className="text-sm">React + TypeScript</p>
          <p className="text-sm">Modern, responsive screen</p>
          <Ticks items={FRONTEND_TICKS} />
        </Block>

        {/* Two-way arrow between Frontend and Backend, with its label. Down on a phone. */}
        <div className="flex flex-col items-center justify-center text-center text-sm font-semibold text-[#12284c] xl:col-start-2">
          <span className="xl:hidden">HTTPS / REST API</span>
          <span className="hidden xl:block">HTTPS</span>
          <span className="hidden xl:block">/ REST API</span>
          <span className="block xl:hidden">
            <DownArrow heads="both" />
          </span>
          <span className="hidden xl:block w-full">
            <SideArrow />
          </span>
        </div>

        <Block title="Backend" icon={Server} tone="green" status={true} dashed className="xl:col-start-3">
          <p className="text-sm">Node.js + TypeScript</p>
          <ul className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {BACKEND_TILES.map((tile) => {
              const isUser = tile === "User";
              const tileOn = isUser ? userTileOn : true;
              return (
                <li
                  key={tile}
                  className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-[#9ad9ae] bg-white/80 px-1 py-2 text-center text-sm font-semibold"
                >
                  <span className="break-words">{tile}</span>
                  {!tileOn && (
                    <span className="inline-flex items-center gap-1 text-missing">
                      <Clock aria-hidden="true" className="size-3.5" />
                      Planned
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-1 text-sm">Today: Next.js API routes. Planned: a separate NestJS service.</p>
        </Block>

        {/* Dashed two-way arrow between Backend and External AI (dashed down on a phone) */}
        <div className="flex items-center justify-center xl:col-start-4">
          <span className="block xl:hidden">
            <DownArrow heads="both" dashed />
          </span>
          <span className="hidden xl:block w-full">
            <SideArrow dashed />
          </span>
        </div>

        <Block title="External AI" icon={Bot} tone="blue" status={true} className="xl:col-start-5">
          <p className="text-sm">Today: Google Gemini. Planned: OpenAI.</p>
          <p className="text-sm">It only suggests. Our code checks.</p>
        </Block>

        {/* Up arrow from Key features into Frontend (laptop only) */}
        <div className="hidden items-center justify-center xl:col-start-1 xl:flex">
          <DownArrow heads="start" className="h-9" />
        </div>
        {/* From Backend to the four boxes (laptop only) */}
        <div className="hidden xl:col-span-3 xl:col-start-3 xl:block">
          <SplitArrow from={50} to={[12, 37.5, 62.5, 88]} />
        </div>

        {/* Row 4, left: Key features, under Frontend. */}
        <Block title="Key features" icon={Sparkles} tone="purple" status={true} dashed className="xl:col-span-2 xl:col-start-1 xl:mr-5">
          <Ticks items={KEY_FEATURES} />
        </Block>

        {/* Row 4, right: four boxes under Backend. On a phone, a line says Backend uses them. */}
        <p className="pt-1 text-center text-sm font-semibold text-[#12284c] xl:hidden">The backend also uses</p>
        <div className="grid min-w-0 grid-cols-2 gap-3 xl:col-span-3 xl:col-start-3 xl:grid-cols-4 xl:gap-2">
          <Block title="PostgreSQL" icon={Database} tone="violet" status={resolve("accounts", accountsOn, redisOn)} small>
            <p className="text-sm">Accounts and saved chats</p>
          </Block>
          <Block title="Redis" icon={Gauge} tone="red" status={resolve("redis", accountsOn, redisOn)} small>
            <p className="text-sm">Rate limiting.</p>
            <p className="text-sm">Planned: cache</p>
          </Block>
          <Block title="BullMQ" icon={Layers} tone="yellow" status={resolve("planned", accountsOn, redisOn)} small>
            <p className="text-sm">Background jobs</p>
          </Block>
          <Block title="OpenTelemetry" icon={Activity} tone="teal" status={resolve("planned", accountsOn, redisOn)} small>
            <p className="text-sm">Logging and monitoring</p>
          </Block>
        </div>

        {/* Row 5: Security | DevOps and scaling | Observability (full width) */}
        <div className="grid min-w-0 gap-3 xl:col-span-5 xl:grid-cols-3 xl:gap-x-4 xl:gap-y-0 xl:pt-2">
          <div className="hidden xl:col-span-3 xl:block">
            <SplitArrow to={[16.5, 50, 83.5]} />
          </div>
          <Block title="Security" icon={ShieldCheck} tone="green" status={null}>
            <ul className="mt-1 space-y-1.5">
              {SECURITY.map((line) => (
                <LineItem key={line.text} text={line.text} status={resolve(line.source, accountsOn, redisOn)} />
              ))}
            </ul>
          </Block>

          <Block title="DevOps and scaling" icon={Cloud} tone="blue" status={null}>
            <ul className="mt-1 space-y-1.5">
              {DEVOPS.map((line) => (
                <LineItem key={line.text} text={line.text} status={resolve(line.source, accountsOn, redisOn)} />
              ))}
            </ul>
          </Block>

          <Block title="Observability" icon={Eye} tone="purple" status={null}>
            <ul className="mt-1 space-y-1.5">
              {OBSERVABILITY.map((line) => (
                <LineItem key={line.text} text={line.text} status={resolve(line.source, accountsOn, redisOn)} />
              ))}
            </ul>
          </Block>
        </div>
      </div>
    </section>
  );
}
