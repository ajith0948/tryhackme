# Joining the two halves

Do this three times: Friday night, Saturday at 5 PM, and once more after the final checks. It takes about 20
minutes. Use Person 1's laptop, because it has the Gemini key. Open the folder in Claude Code and type `join`.

## Before the first join

| Person 1 | Person 2 |
|---|---|
| Tasks 1 to 7 ticked | Tasks 1 to 3 ticked (1 to 6 is better) |
| Both lines in `src/plug/` point at the engine | |
| `npm run check` passes | `npm run check` passes |
| Branch `engine` pushed | Branch `screen` pushed |

## Steps

1. `git status` must be clean. Then `git fetch origin`.
2. `git checkout main`, then `git pull`.
3. `git merge origin/engine`, then `git merge origin/screen`. No conflicts are expected, because each
   person owns different files. If there is one: engine files follow Person 1, screen files follow
   Person 2, and anything else, ask both.
4. First join only: delete the demo data with `git rm -r src/mock`. If the build then fails, a plug
   file still points at the demo data.
5. `npm ci`, then `npm run check`. From the second join on, also `npm run e2e`. Those browser tests use made-up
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
7. Commit. Ask the user, then `git push origin main`. Vercel puts it live by itself.
8. Both people catch up, each on their own laptop: `git fetch origin`, then `git checkout engine` (Person 1) or
   `git checkout screen` (Person 2), then `git merge origin/main`, then `npm ci`. Each folder now holds both halves.
   That is expected, but still change only your own files.

## On the live link

- [ ] Vercel has `GEMINI_API_KEY` (Project → Settings → Environment Variables). If it was just added, redeploy
- [ ] The result is not the quick check. If it is, the key is missing or wrong
- [ ] Open the link in a **private window** and on a **phone with Wi-Fi off**. It must not ask anyone to sign in

Send judges only the main address, like `briefready.vercel.app`. The long addresses with random
letters ask for a Vercel login.

## If it goes wrong

`git merge --abort` undoes a merge in progress. The old live version keeps working until a new push
succeeds, and Vercel → Deployments → Instant Rollback brings back any earlier one.
