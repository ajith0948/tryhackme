# Architecture

## How one review works

```
 Person 2: the screen                       Person 1: the engine
 ────────────────────                       ────────────────────
 Paste box ──── quickScan(text) ──────────▶ instant vague-word check (in the browser)
     │
     └── POST /api/review { text } ───────▶ 1  Hide emails and some phone numbers
                                            2  Number the sentences
                                            3  ONE AI CALL: Gemini proposes points       ◀ only AI step
                                            4  Quote check: are these the client's words?
                                            5  Clause check: no "no", "maybe" or "or" nearby?
                                            6  Evidence check: a real date, number or amount?
                                            7  Checklist: anything not covered is Missing
                                            8  Templates build the brief and questions
 Highlights, tabs, edit, copy ◀── ReviewResult (JSON)
```

If step 3 fails or takes too long, steps 1, 2, 7 and 8 still run. That is the **quick check**.
It never marks anything Confirmed.

## Chats

The screen can hold several chats at once, listed on the left, and a chat can go on with the client's reply.
Chats live in the page's memory (React state), and the chats of the person who is logged in are also kept in their account
(next section). A reply is just more of the client's text: the screen sends the first message and each reply joined with a blank line, and
the engine reviews that text as usual, so every quote still points at the client's own words. The engine knows
nothing about chats: what the reply settled (`replySummary`, `answeredLater` in `src/lib/chats.ts`) is worked out
on the screen from the result, and the verdict's words live in `src/lib/verdict-words.ts`. The details and the
exact words on screen are in [CHATS.md](CHATS.md).

## Accounts and saved chats

Anyone can use the app (`/app`). A visitor is a guest: 10 reviews an hour, and chats stay in the browser tab. People who log
in get 30 reviews an hour and their chats are saved. The details, the limits and the steps to switch it on are in
[ACCOUNTS.md](ACCOUNTS.md).

```
 The screen                                 The server (the same Next.js app)
 ──────────                                 ─────────────────────────────────
 Login card ────── /api/auth/* ───────────▶ Better Auth ──▶ PostgreSQL: people, logins, sessions
 Saved chats ───── /api/chats ────────────▶ 1  Who is logged in? (asked from the database)
   (only when      GET, PUT, DELETE         2  Only this person's chats
    logged in)                              3  Encrypt or decrypt ──▶ PostgreSQL: the chat table
 Review ────────── /api/review ───────────▶ the engine, as above. It stores nothing
                                            All three count tries in Redis, or in memory
```

Without the keys nobody can log in, and the login card says that login is not switched on yet.

## Health check

`GET /api/health` answers `{"ok": ..., "database": "ok" | "down" | "off", "redis": ..., "ai": ...}`. Redis and the AI
use the same three words. The status is `503` only when the database is down. `"ai": "ok"` means the Gemini key is
accepted; Google can still be too busy to answer. The answer is kept for 30 seconds.

## Sample cache

Redis keeps the AI's raw reply for our own three sample messages, for 24 hours. Every point in a cached reply is still
checked by our code. A client's text is never put in Redis.

## GitHub Actions

`.github/workflows/check.yml` runs on every push and pull request: lint, the tests against a Postgres database, and the
build. It needs no keys.

## The stack

| Part | Choice |
|---|---|
| App | Next.js 16.5, React 19, TypeScript 5 |
| Look | Tailwind CSS 4, shadcn/ui |
| AI on the live site | Google Gemini, free tier: `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite` as backup |
| AI on a laptop (optional) | Qwen2.5 7B through Ollama |
| Checking the AI's reply | Zod, and our own rules |
| Login | Better Auth 1.7, in our own app. Email and password with a 6-digit code sent to the email, Google, GitHub |
| Database | PostgreSQL on Neon, through `pg`. For accounts and saved chats only |
| Rate limits | Redis on Upstash, or memory without it |
| Emails | Gmail, through nodemailer. Only the codes and "password changed" |
| Tests | Vitest, Playwright |
| Hosting | Vercel, free tier |

Keep TypeScript at version 5. Version 7 breaks the lint check.

## Who owns which files

| Files | Owner |
|---|---|
| `src/engine/**`, `src/plug/**`, `scripts/**`, `testset/**`, `tests/unit/engine/**`, `docs/person-1-engine/**`, `docs/TESTING.md` | Person 1 |
| `src/app/**` (except `src/app/api/**`), `src/components/**`, `src/lib/**`, `public/**`, `tests/unit/screen/**`, `tests/e2e/**`, `docs/person-2-screen/**`, `docs/SUBMISSION.md`, `README.md` | Person 2 |
| `src/contract/**`, `src/mock/**`, `src/accounts/**`, `src/app/api/**`, `tests/unit/contract.test.ts`, `package.json`, `package-lock.json`, all config files, `CLAUDE.md`, `.claude/**` and every other document | Shared: do not edit alone |

Nobody edits the other person's files, so the two halves join without conflicts.

## The contract

`src/contract/index.ts` is the agreement between the halves:

- `POST /api/review` takes `{ text }` and returns a `ReviewResult`, or a `ReviewError` with status 400 or 429.
- `quickScan(text)` runs in the browser and returns instantly.

`src/plug/` decides who answers, and it points at `src/engine/`. While the screen was being built it pointed at demo
data, so the screen could be finished before the engine.

## Main decisions, and why

| Decision | Why |
|---|---|
| The AI proposes, our code decides | AI models fill gaps with guesses. Code that checks word for word cannot |
| The AI cites a sentence number and exact words | We can prove every quote, or reject it |
| Our templates write the brief and questions | Nothing invented can reach the client |
| One AI call per review | Fast, free, and only one thing that can fail |
| Guests can use the app, with a lower limit | Anyone can try it without an account, and the rate limits keep the free AI quota safe. Text is stored only for people who log in, encrypted |
| Saved chats are encrypted before they reach the database | Client messages are private, even from someone who can read the database. Their owner can delete them |
| Users are in our own database | No other company holds our accounts. Passwords are kept only as Argon2id hashes |
