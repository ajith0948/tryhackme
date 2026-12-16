# BriefReady

**Paste a vague client message. See what the client confirmed, what is unclear, and what is missing, then send
the right questions.**

Clients send messages like "Build a modern website quickly". The details that decide the price and the deadline
are missing, so freelancers guess, and the guesses turn into extra work and arguments. BriefReady turns the message
into a draft brief, a checklist and a list of questions, with the client's exact words as proof.

**The one rule: if the client did not write it, BriefReady does not state it.**

Live link: https://tryhackme-eosin.vercel.app

## How it works

1. **Sign up** (a 6-digit code is sent to your email) or log in. Only logged-in people can review a message. Your chats are kept.
2. **Paste** the client's message (or try a sample).
3. **Review.** Every point is sorted into **Confirmed**, **Unclear** or **Missing**. Confirmed and Unclear points show the client's exact words.
4. **Edit and copy** the brief, the checklist and the questions, then send the questions to your client.

Why you can trust it:

- The AI (Google Gemini, free plan) only **proposes** points. Our own code then checks each one against the message,
  word for word, and rejects anything the client did not say.
- Vague words ("modern", "ASAP") can never be Confirmed.
- The brief, checklist and questions are written by our code, never by the AI.
- If the AI fails, you still get a result (the quick check), never a dead screen.
- We never log what you paste. Only people who log in can use BriefReady, and their chats are saved to their
  account, encrypted. They can delete them any time.
- The message goes to Google Gemini to be read. We use Google's free plan, so Google may keep it and use it to improve
  its products. Leave out anything secret.
- Email addresses, Indian mobile numbers and phone numbers that start with + are hidden before the message goes to the AI.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer, or 24.7 or newer if you want login to work too.

```
npm install
copy .env.example .env.local      (macOS/Linux: cp .env.example .env.local)
```

Open `.env.local` and paste a free Gemini key after `GEMINI_API_KEY=`
(get one at https://aistudio.google.com/apikey, do not add billing). Then:

```
npm run dev
```

Open http://localhost:3000. **One command runs everything:** the screen and the engine are the same Next.js app, and
the engine answers at `/api/review`. Without a key you still get the quick check.

**Login and saved chats** need their keys, and the app cannot be used without them (the engine and `npm run review` still work). To switch them
on, follow "Switching it on" in [docs/ACCOUNTS.md](docs/ACCOUNTS.md).
An optional Cloudflare Turnstile robot check on sign up and forgot password is described there too ("Cloudflare Turnstile").
Health check, sample cache and the GitHub Actions check are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Optional: set `AI_PROVIDER=ollama` to use a local Qwen 2.5 7B model through [Ollama](https://ollama.com) instead.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app on your laptop |
| `npm run check` | Lint, unit tests and a production build |
| `npm run e2e` | Browser tests, at laptop and phone size |
| `npm run db:setup` | Make the tables for login and saved chats (once, after adding the keys) |
| `npm run review -- "message"` | Try the engine from the terminal |
| `npm run score` | Score the engine on `testset/cases.json` |

## What is inside

| Folder | What it holds |
|---|---|
| `src/engine` | The engine: text tools, the AI call, the quote and clause checks, and the templates |
| `src/app`, `src/components`, `src/lib` | The screen |
| `src/accounts` | Login and saved chats, on the server |
| `src/contract` | The agreement between the two: the request and result types |
| `tests`, `testset` | Unit tests, browser tests and the 20-message test set |
| `docs` | Product, architecture, engine rules and submission notes. Start with `docs/ARCHITECTURE.md` |

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, Zod, Better Auth, PostgreSQL, Vitest and Playwright.

## Team

Touch Grass Devs: Naveed Arshad A, Ajith K and Praveen Kumar S. Built for the TryHackingMe "We Code Coders" hackathon.
