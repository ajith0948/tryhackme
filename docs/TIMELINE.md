# When each part was built

We want to be straight about this. The organisers check that the product was built inside the event windows, so
here is every commit on `main`, with its real time from git. We have not rewritten or re-dated any commit. All times
are India time (IST, UTC+5:30).

| Window | From | To |
|---|---|---|
| Round 2 build (72 hours, with the 16-hour extension) | 11 Dec | 14 Dec, about 02:00 |
| Between Round 2 and Round 3 | 14 Dec, 02:00 | 16 Dec, 23:59 |
| Round 3 build (72 hours) | 16 Dec, 23:59 | 19 Dec, 23:59 |

## Round 2 window (11 to 14 Dec, 02:00)

45 commits, from the starter commit `ff486d5` (11 Dec 12:46) to Naveed's polish commit `62f4ba6` (13 Dec 13:03).
This is the product judged in Round 2: the paste box, the review (Confirmed, Unclear, Missing), the verification
receipt, the editable brief, checklist and questions, copy, the quick check, and contact masking.

## Between the rounds (14 Dec 02:00 to 16 Dec 23:59): outside both windows

These six commits were made after Round 2 closed and before Round 3 opened.

| Time | Commit | Who | What |
|---|---|---|---|
| 14 Dec 03:24 | `99d12e1` | Ajith K | Several chats in a sidebar; the client's reply in the same chat, with a verdict |
| 15 Dec 21:57 | `6cfdafd` | Ajith K | Simpler "You're good to go" card; engine fixes from the Round 1 review |
| 16 Dec 11:33 | `0d16bcc` | Ajith K | Login, saved chats, new About page |
| 16 Dec 14:05 | `68dbac5` | Ajith K | Email-code login, landing page, chat-style app |
| 16 Dec 15:45 | `9510bb7` | Ajith K | GitHub Actions, health check, cached sample answers, Cloudflare Turnstile |
| 16 Dec 16:01 | `8135ced` | Ajith K | Node 24.7 needed; product rule 6 updated for saved chats |

We are listing these openly rather than hiding them. If the judges decide this work should not count, the Round 2
product plus the Round 3 commits below is what we stand behind.

## Round 3 window (from 16 Dec 23:59)

| Time | Commit | Who | What |
|---|---|---|---|
| 17 Dec 00:06 | `76023fd` | Ajith K | CI makes the database tables before the login tests |
| 17 Dec 00:39 | `a78c9fd` | Ajith K | Try the AI again when Google is busy; AI status in the health check |

Everything after this point is listed in `git log` on `main`, with its real time.

To check any of this yourself:

```
git log --reverse --format="%ad  %h  %an  %s" --date=format:"%d %b %H:%M"
```
