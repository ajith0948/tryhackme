# The About page: exact layout and words

Reference picture: `D:\Downloads\WhatsApp Image 2026-12-15 at 20.14.58.jpeg` (open it with the Read tool).
Honesty rule of this product: never claim something that is not true. Parts that are only planned say **Planned**.

## Layout

Laptop (1280px and wider, because the sidebar takes 288px of it): two columns. **Left, 400px:** the login card, sticky (`top-8`), so it stays in view.
**Right:** sections 1 to 4. Under both, full width: sections 5 to 7.
Smaller screens: one column in this order: section 1, the login card, then the rest. No sideways scrolling at 360px.

## Right column

**1. Opening**
- Small label: THE IDEA BEHIND IT
- H1: Better briefs. / Better beginnings**.** (blue full stop, as today)
- Text: "Clients write one line and expect a finished plan. BriefReady turns that line into a brief you can both agree on, and shows exactly what to ask next."
- Buttons: **Try it now** (primary) · **See how it works** (quiet)

**2. One message, made clear** (this is real output for the sample "Build a modern website quickly")
- A chat bubble: "Build a modern website quickly", labelled "What the client wrote"
- Three small cards in the product's own label colours (`confirmed`, `unclear`, `missing` tokens):
  - **Confirmed** · Website · from "website"
  - **Unclear** · "quickly": no exact date given · "modern": people can picture this differently
  - **Missing** · What it must do · Which pages · Budget · and 3 more
- A line: "Then it writes the questions for you:" and one example in a quote box: You said "quickly". What date do you need it by, and is that date fixed?

**3. How it helps** (four cards, 2 by 2; icon, title, one sentence)
- **No more guessing** "See what is agreed and what is not before you give a price or a date."
- **Proof for every point** "Each Confirmed and Unclear point shows the client's exact words, so nobody argues about who said what."
- **Questions ready to send** "Copy them, send them, and paste the reply back. BriefReady tells you what was answered."
- **Know when to start** "When nothing is left to ask, it says so: You're good to go."

**4. Who it is for** (three tiles, icon + title + one sentence)
- **Freelancers** "Quote the right price the first time."
- **Small teams** "Everyone works from the same brief."
- **Clients** "Answer a few clear questions instead of ten long calls."

## Full width

**5. System architecture** (the picture, built in HTML and Tailwind, not an image)

Header bar: dark navy (`#12284c`), rounded, a rocket icon, **BriefReady – System Architecture** in white. Under it, in
italics: "Turn project requests into clear, actionable briefs". Then a legend: a green tick = **Working today**, a grey
clock = **Planned**. A box that is only planned says **Planned** in words too. Lines inside a box show the icon alone, with
the word for screen readers.

Blocks, with the picture's colours (pale fill, 1px border, navy text), joined by thin navy lines and arrows from 1280px up.
Below that the blocks stack, with a small down arrow between the main ones.

| Block | Colour | Content | Status |
|---|---|---|---|
| Users | pale blue | Freelancers · Small teams · Clients | Working today |
| CDN + load balancer | pale purple | "Today: Vercel's network. Planned: our own Nginx." | Working today |
| Frontend | pale blue | React + TypeScript. "Modern, responsive screen". Ticks: Paste request · View analysis · Edit and copy brief | Working today |
| Backend | pale green, dashed border | Node.js + TypeScript. Eight tiles: Request · Analysis · Requirement · Evidence · Brief · Question · Validation · User. "Today: Next.js API routes. Planned: a separate NestJS service." | Working today; User tile follows `accountsOn` |
| External AI | pale blue | "Today: Google Gemini. Planned: OpenAI." "It only suggests. Our code checks." | Working today |
| PostgreSQL | pale violet | Accounts and saved chats | `accountsOn` |
| Redis | pale red | Rate limiting. "Planned: cache" | `redisOn` |
| BullMQ | pale yellow | Background jobs | Planned |
| OpenTelemetry | pale teal | Logging and monitoring | Planned |
| Key features | pale purple, dashed border | Ticks: AI-powered requirement analysis · Clear confirmed vs unclear items · Deliverables checklist · Prioritised questions | Working today |
| Security | pale green | JWT login (`accountsOn`) · Encrypted chats (`accountsOn`) · Rate limiting (today) · Roles and access control (Planned) | per line |
| DevOps and scaling | pale blue | Automatic deploys from GitHub (today) · Scales by itself on Vercel (today) · Docker (Planned) · GitHub Actions (Planned) · AWS (Planned) | per line |
| Observability | pale purple | Prometheus + Grafana · Structured logging · Distributed tracing · Health checks | all Planned |

Between Frontend and Backend: "HTTPS / REST API" with a two-way arrow. Between Backend and External AI: a dashed two-way arrow.
Status is never shown by colour alone: the icon has a text label for screen readers.

**6. The technology** (a table on a laptop, stacked cards on a phone: Layer · Today · Planned)

| Layer | Today | Planned |
|---|---|---|
| Frontend | React + TypeScript (Next.js) | Same |
| Backend | Node.js (Next.js API routes) | NestJS |
| Database | PostgreSQL on Neon * | Same |
| Database access | SQL through `pg` * | Prisma |
| AI | Google Gemini | OpenAI API |
| Validation | Zod | Zod + NestJS DTOs |
| Rate limits and cache | Redis on Upstash ** | Redis cache as well |
| Queue | Not needed yet | BullMQ |
| Login | JWT and secure sessions (Better Auth) * | Same, with roles |
| API documentation | Written by hand | Swagger |
| Testing | Vitest + Playwright | Jest + Supertest for NestJS |
| Containers | Not needed yet | Docker |
| CI/CD | Vercel, from GitHub | GitHub Actions |
| Cloud | Vercel | AWS |
| Monitoring | Vercel logs | OpenTelemetry, Prometheus, Grafana |
| Reverse proxy | Vercel's network | Nginx |

`*` when `accountsOn` is false, Today says "Being set up". `**` when `redisOn` is false, Today says "In memory".
A note under the table says what a star means: "* Needs accounts." and "** Needs Redis."

**7. Your words stay yours** (shield icon, pale blue box)
- "The AI only suggests points. Our own code checks every one against the client's message, word for word, and throws out anything the client did not say."
- "Email addresses, Indian mobile numbers and phone numbers that start with + are hidden before the message goes to the AI."
- "If you don't log in, we don't store what you paste. If you log in, your chats are saved to your account, encrypted, and you can delete them any time."
- "The message goes to Google Gemini to be read. We use Google's free plan, so Google may keep it and use it to improve its products. Leave out anything secret."

Then the blue "Ready for a clearer start?" band with **Try it now**, as today.

## Props

`src/components/about/index.tsx` puts the login card and the page together. `app-shell.tsx` downloads that file after the
review page is ready. The card sits in a box with the id `login-card`, so **Log in** can bring it into view.

```ts
interface AboutPageProps {
  /** The finished login card. The page only places it. */
  loginCard: React.ReactNode;
  accountsOn: boolean;
  redisOn: boolean;
  onStart(): void;
  onHow(): void;
}
```

## Look

Reuse the tokens in `src/app/globals.css` and the style of `src/components/info-page.tsx`: `rounded-2xl`, `shadow-panel`,
`animate-fade-up`, `text-ink`, `text-muted-foreground`, `bg-brand-soft`. Light theme only. No text under 14px. Buttons at least
44px tall. Contrast at least 4.5:1. Icons from `lucide-react` (no brand logos: use Database, Server, Zap, Layers, Activity,
ShieldCheck, Cloud, Rocket, Globe, Monitor, and so on). Motion only with `motion-safe:`. Do not edit `globals.css`.
