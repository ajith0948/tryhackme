---
name: start
description: Start or carry on building BriefReady. Use when the user types start, go, next or continue, or asks what to do next.
---

1. Read `CLAUDE.local.md` to see which person this is, then that person's `PROGRESS.md`.
2. If `node_modules` is missing, run `npm ci`. Before the first commit, run `git config user.email`. If it does not end in
   `@users.noreply.github.com`, **STOP**: everyone can see a public project's emails. Ask the user to do step 3 of
   `START-HERE.md`.
3. Find the first unticked task. Read that task in `PLAN.md`, and the documents it names. Do not
   read the whole plan.
4. Tell the user in one line: the task, its model, and what they will see at the end.
5. Do the task, following its **Model** line (see CLAUDE.md).
6. Run `npm run check`. Fix what fails.
7. Tick the task in `PROGRESS.md`, add one line on what was done, and commit.
8. Carry on with the next task without asking. Stop only at a line marked **STOP**, when the user
   must do something, or when every task is ticked.

At a **STOP**, tell the user exactly what to do, in numbered steps, and wait.

If the user seems close to their usage limit, finish the current step, commit, and tell them to
type `start` again later. Nothing is lost.
