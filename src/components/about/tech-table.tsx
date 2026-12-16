/** Section 6: the technology, today and planned. Words from docs/ABOUT-PAGE.md. */
const HEADING = "The technology";
const NOTE_ACCOUNTS = "* Needs accounts.";
const NOTE_REDIS = "** Needs Redis.";
const BEING_SET_UP = "Being set up";
const IN_MEMORY = "In memory";

interface Row {
  layer: string;
  today: string;
  planned: string;
  /** Which switch the "Today" text depends on. */
  needs?: "accounts" | "redis";
}

const ROWS: Row[] = [
  { layer: "Frontend", today: "React + TypeScript (Next.js)", planned: "Same" },
  { layer: "Backend", today: "Node.js (Next.js API routes)", planned: "NestJS" },
  // A no-break space before each star, so a star never wraps onto a line of its own.
  { layer: "Database", today: "PostgreSQL on Neon *", planned: "Same", needs: "accounts" },
  { layer: "Database access", today: "SQL through pg *", planned: "Prisma", needs: "accounts" },
  { layer: "AI", today: "Google Gemini", planned: "OpenAI API" },
  { layer: "Validation", today: "Zod", planned: "Zod + NestJS DTOs" },
  { layer: "Rate limits and cache", today: "Redis on Upstash **", planned: "Redis cache as well", needs: "redis" },
  { layer: "Queue", today: "Not needed yet", planned: "BullMQ" },
  { layer: "Login", today: "JWT and secure sessions (Better Auth) *", planned: "Same, with roles", needs: "accounts" },
  { layer: "API documentation", today: "Written by hand", planned: "Swagger" },
  { layer: "Testing", today: "Vitest + Playwright", planned: "Jest + Supertest for NestJS" },
  { layer: "Containers", today: "Not needed yet", planned: "Docker" },
  { layer: "CI/CD", today: "Vercel, from GitHub", planned: "GitHub Actions" },
  { layer: "Cloud", today: "Vercel", planned: "AWS" },
  { layer: "Monitoring", today: "Vercel logs", planned: "OpenTelemetry, Prometheus, Grafana" },
  { layer: "Reverse proxy", today: "Vercel's network", planned: "Nginx" },
];

/** The "Today" text, with "Being set up" or "In memory" when the switch is off. */
function todayText(row: Row, accountsOn: boolean, redisOn: boolean): string {
  if (row.needs === "accounts" && !accountsOn) return BEING_SET_UP;
  if (row.needs === "redis" && !redisOn) return IN_MEMORY;
  return row.today;
}

export interface TechTableProps {
  accountsOn: boolean;
  redisOn: boolean;
}

export function TechTable({ accountsOn, redisOn }: TechTableProps) {
  return (
    <section aria-labelledby="tech-title" className="min-w-0 motion-safe:animate-fade-up">
      <h2 id="tech-title" className="text-2xl font-bold tracking-[-0.02em] text-ink">
        {HEADING}
      </h2>

      {/* Laptop and tablet: a real table */}
      <div className="mt-5 hidden overflow-hidden rounded-2xl border bg-card shadow-panel md:block">
        <table className="w-full border-collapse text-left text-base">
          <caption className="sr-only">The technology: what runs today and what is planned</caption>
          <thead className="bg-brand-soft text-ink">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Layer
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Today
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Planned
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.layer} className="border-t align-top">
                <th scope="row" className="px-4 py-3 font-semibold text-ink">
                  {row.layer}
                </th>
                <td className="px-4 py-3 text-ink">{todayText(row, accountsOn, redisOn)}</td>
                <td className="px-4 py-3 text-muted-foreground">{row.planned}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: stacked cards */}
      <ul className="mt-5 grid gap-3 md:hidden">
        {ROWS.map((row) => (
          <li key={row.layer} className="rounded-2xl border bg-card p-4 shadow-panel">
            <h3 className="text-base font-semibold text-ink">{row.layer}</h3>
            <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="font-semibold text-muted-foreground">Today</dt>
                <dd className="break-words text-ink">{todayText(row, accountsOn, redisOn)}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted-foreground">Planned</dt>
                <dd className="break-words text-ink">{row.planned}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      {/* Only the notes for the stars that are really shown. */}
      {accountsOn || redisOn ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {[accountsOn && NOTE_ACCOUNTS, redisOn && NOTE_REDIS].filter(Boolean).join(" ")}
        </p>
      ) : null}
    </section>
  );
}
