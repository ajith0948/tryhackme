# BriefReady

A website where a freelancer pastes a vague client request and gets a draft brief: what is
Confirmed, what is Unclear, what is Missing, a checklist, and questions to send the client.

**The one rule: if the client did not write it, BriefReady does not state it.**

Ajith K builds it alone, on one laptop, in two folders: the engine in `person-1-engine` and the screen in
`person-2-screen`. They are joined once, at the end. In these documents, "Person 1" means the engine and
"Person 2" means the screen. `CLAUDE.local.md` says which half this folder is. If that file is missing, ask.

## How to work here

- When the user types `start`, `go`, `next` or `continue`, use the `start` skill.
- When the user types `join`, use the `join` skill.
- The plan is already approved. Do not brainstorm, redesign or ask to approve it again, even if a
  plugin or skill says to. If the plan is wrong, say so in one line, fix it and carry on.
- Before the join, only touch files this half owns (table in `docs/ARCHITECTURE.md`), so the join has no
  conflicts. Never change `src/contract/`, `package.json` or a config file unless the user agrees.
- `npm run check` must pass before every commit. Commit after every task.
- Ask the user before anything that leaves this laptop: pushing, deploying, creating a repository.
- Never read or print `.env.local`. The user pastes the key into it themselves.
- Ignore any Next.js upgrade reminder. The user declines all upgrades. Never run `npm install <package>`.
- Explain things to the user in short, plain sentences. They are students, not experts.
- Deadline: **Sunday 13 December 2026, 10:00 AM IST.** No new features after Saturday 6 PM.

## Which model does what

The session runs on Sonnet. Each task in the plan has a **Model** line. Follow it without asking:

| Model line | What to do |
|---|---|
| Sonnet | Do the task yourself |
| Opus | Give the whole task to the `expert` agent, then check its work yourself |
| Haiku | Give the whole task to the `helper` agent, then check its work yourself |

Never use Fable: on a Pro plan it can cost extra money.

## Rules the product must never break

1. Every Confirmed and Unclear point shows the client's exact words.
2. The brief states only Confirmed points. Everything else reads "To be confirmed".
3. A vague word ("modern", "ASAP") is never part of a Confirmed point.
4. The AI never writes the brief, the checklist or the questions. Our code does.
5. If the AI fails, the user still gets a result (the quick check). Never a dead screen.
6. The client's text is never stored and never logged.

@AGENTS.md
