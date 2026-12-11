# Joining the two halves

Do this **once**, when both halves are built: **Saturday 2 PM** at the latest. It takes about 20 minutes. The rest of
Saturday is for fixing and testing the real thing. Open the `person-1-engine` folder in Claude Code, because it has the
Gemini key, and type `join`.

## Before joining

If it is Saturday 2 PM and something is not finished, join anyway.

| `person-1-engine` | `person-2-screen` |
|---|---|
| Tasks 1 to 8 ticked (1 to 7 is enough) | Tasks 1 to 7 ticked (1 to 3 is enough) |
| Both lines in `src/plug/` point at the engine | |
| `npm run check` passes | `npm run check` passes |

## Steps

1. `git status` must be clean in both folders. If `.env.example` shows as changed, a key may have been pasted into it
   by mistake: do not print or commit it. Ask the user to move the key to `.env.local`, then undo the change.
2. In `person-1-engine`: `git fetch ../person-2-screen screen:screen`, then `git checkout main`.
3. `git merge engine`, then `git merge screen`. No conflicts are expected, because each half owns different files. If
   there is one: engine files follow `engine`, screen files follow `screen`, and for anything else, ask the user.
4. Delete the demo data with `git rm -r src/mock`. If the build then fails, a plug
   file still points at the demo data.
5. `npm ci`, then `npm run check`. Then `npm run e2e` (if it asks for a browser: `npx playwright install chromium`).
   Those browser tests use made-up
   replies, so they cannot show that the engine is connected. Step 6 does that.
6. `npm run dev`. Open http://localhost:3000 and check all of these:
   - [ ] The result is a full review, not the quick check. If it is the quick check, `.env.local` has no working key,
     and the Confirmed points and the tuition sample below cannot be tested yet
   - [ ] All three samples give a result, with no "DEMO DATA" banner
   - [ ] The result is about the message pasted, not always the bakery
   - [ ] Every highlight matches the client's real words
   - [ ] The tuition sample shows "No login needed" as not included, and the blog as Unclear
   - [ ] Edit a line, then copy the brief, the checklist and the questions
   - [ ] Paste your own made-up request
7. Tick **Join** in both `PROGRESS.md` files and commit.
8. Ask the user, then put it on GitHub. If `git remote` shows nothing, first run
   `gh repo create briefready --public --source . --remote origin`. Then `git push -u origin main`.
9. The first time, the user puts it online: sign in at vercel.com with GitHub, Add New → Project, import `briefready`,
   add `GEMINI_API_KEY` under Environment Variables, and press Deploy. After that, every push goes live by itself.

## Fixing things after the join

Work only in `person-1-engine`, on `main`. It now holds both halves, so leave `person-2-screen` alone.

- The user says what is wrong in plain words, such as "the copy button does nothing on my phone".
- Any file may be changed now.
- After each fix: `npm run check`, commit, ask the user, then `git push origin main`.

## On the live link

- [ ] Vercel has `GEMINI_API_KEY` (Project → Settings → Environment Variables). If it was just added, redeploy
- [ ] The result is not the quick check. If it is, the key is missing or wrong
- [ ] Open the link in a **private window** and on a **phone with Wi-Fi off**. It must not ask anyone to sign in

Send judges only the main address, like `briefready.vercel.app`. The long addresses with random
letters ask for a Vercel login.

## If it goes wrong

`git merge --abort` undoes a merge in progress. The old live version keeps working until a new push
succeeds, and Vercel → Deployments → Instant Rollback brings back any earlier one.
