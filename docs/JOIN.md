# Joining the two halves

Do this **once**, when both people have finished building: **Saturday 2 PM** at the latest. It takes about 20 minutes.
The rest of Saturday is for fixing and testing the real thing. Use Person 1's laptop, because it has the Gemini key. Open the folder in Claude Code and type `join`.

## Before joining

If it is Saturday 2 PM and somebody is not finished, join anyway.

| Person 1 | Person 2 |
|---|---|
| Tasks 1 to 8 ticked (1 to 7 is enough) | Tasks 1 to 7 ticked (1 to 3 is enough) |
| Both lines in `src/plug/` point at the engine | |
| `npm run check` passes | `npm run check` passes |
| Branch `engine` pushed | Branch `screen` pushed |

## Steps

1. `git status` must be clean. Then `git fetch origin`.
2. `git checkout main`, then `git merge origin/main`.
3. `git merge origin/engine`, then `git merge origin/screen`. No conflicts are expected, because each
   person owns different files. If there is one: engine files follow Person 1, screen files follow
   Person 2, and anything else, ask both.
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
7. Tick **Join** in both `PROGRESS.md` files and commit. Ask the user, then `git push origin main`. Vercel puts it live by itself.
8. Both people move to the joined version, each on their own laptop: `git fetch origin`, `git checkout main`,
   `git merge origin/main`, then `npm ci`. Each folder now holds both halves.

## Fixing things after the join

Both people now work on `main`, each on their own laptop. Nobody has to join again.

- Tell Claude what is wrong in plain words, such as "the copy button does nothing on my phone".
- Still change only your own files: the engine is Person 1's, the screen is Person 2's.
- Before each fix: `git fetch origin`, then `git merge origin/main`.
- After each fix: `npm run check`, commit, ask the user, then `git push origin main`. If that is refused, the other
  person pushed first: get their version as above, and push again.
- Person 2's laptop has no Gemini key, so it always shows the quick check. That is normal: use the live link to see
  full reviews.

## On the live link

- [ ] Vercel has `GEMINI_API_KEY` (Project → Settings → Environment Variables). If it was just added, redeploy
- [ ] The result is not the quick check. If it is, the key is missing or wrong
- [ ] Open the link in a **private window** and on a **phone with Wi-Fi off**. It must not ask anyone to sign in

Send judges only the main address, like `briefready.vercel.app`. The long addresses with random
letters ask for a Vercel login.

## If it goes wrong

`git merge --abort` undoes a merge in progress. The old live version keeps working until a new push
succeeds, and Vercel → Deployments → Instant Rollback brings back any earlier one.
