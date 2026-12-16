# Accounts, saved chats and the About page

Asked for by the team on 15 December. Three things:

1. **An account:** sign up, log in, Google (OAuth 2.0), forgot password.
2. **Saved chats:** when someone is logged in, their chats are kept and come back next time.
3. **A real About page:** the login on the left, what BriefReady does and how it helps on the right, and the system
   architecture below, in the look of the team's picture.

## Decisions

| Question | Answer | Why |
|---|---|---|
| Is login needed to use BriefReady? | **No.** The review works for guests exactly as before | Anyone can try it in one click |
| Database | PostgreSQL on Neon | Matches the architecture picture. Deleting a user deletes their chats. Free plan: 1 GB, wakes up by itself |
| Login code | Better Auth 1.7, inside our app | We do not write our own login security. Users stay in our own database |
| Passwords | Hashed with Argon2id (19 MiB, 2 passes, 1 lane), from Node's own `crypto` | OWASP's first choice. A hash cannot be turned back into the password |
| Session | A random session id in the database, plus a 5-minute signed JWT, both in HttpOnly cookies | The JWT saves database reads. The database row lets us log a device out |
| Rate limits | Upstash Redis. Without it, memory | Counts are shared by all servers |
| Email | Gmail with an app password, through nodemailer | No new service to sign up for |
| Saved chats | Encrypted with AES-256-GCM before they reach the database | The client's words are private, even from someone who can read the database (someone who can also change rows can always replace a password hash) |

**Product rule 6 becomes:** the client's text is never logged. It is stored only for people who log in, encrypted,
and they can delete it. We never store a guest's text.

Nothing may break when the keys are missing (how to add them: "Switching it on", at the end). With no keys, the site works as a guest-only site and the login card
says **"Login is being set up. You can use BriefReady without it."**

## Keys (`.env.local` on a laptop, Environment Variables on Vercel)

| Name | What it is |
|---|---|
| `DATABASE_URL` | Neon connection string (the pooled one) |
| `BETTER_AUTH_SECRET` | 32 random bytes. Signs the cookies |
| `BETTER_AUTH_URL` | `http://localhost:3000`, or the live address |
| `CHATS_KEY` | 32 random bytes in base64. Encrypts the saved chats. If it is lost, saved chats cannot be read |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Optional |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub sign-in. Optional |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Sends the emails. Needed for email sign-up and forgot password. Also read as `G_MAIL_ID`, `APP_PASSWORD` (the names the team already uses) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits. Also read as `KV_REST_API_URL`, `KV_REST_API_TOKEN` (Vercel's names) |

`accountsReady` = `DATABASE_URL`, `BETTER_AUTH_SECRET` and a valid `CHATS_KEY` are set.
Email login is on when `accountsReady` and Gmail is set (on a laptop, without Gmail, the email is printed in the
terminal instead; never in production). When it is off, the server refuses email sign-ups too, not only the form: nobody
could confirm an account, and each one would block its email's owner from the other ways to log in. Google and GitHub are each on when `accountsReady` and both their keys are set.

**The home page is made once, when the site is built,** so that it opens at once. It reads the keys at that moment. After
adding or changing a key on Vercel, deploy again, or the page will not show it.

Login needs **Node.js 24.7 or newer** (Argon2id is new in Node's `crypto`). Reviews work on Node 22 too.

## Files

| File | What it does | Built by |
|---|---|---|
| `src/lib/account-types.ts` | The types both halves share | Lead (Opus) |
| `src/accounts/config.ts` | Reads the keys. `loginMethods()`, `accountsReady()` | Sonnet A |
| `src/accounts/password.ts` | `hashPassword`, `verifyPassword` (Argon2id) | Sonnet A |
| `src/accounts/limiter.ts` | `hit(key, {max, windowSeconds})`: Redis, or memory | Sonnet A |
| `src/accounts/email.ts` | `sendEmail` and the email texts | Sonnet A |
| `src/accounts/auth.ts` | `getAuth()`: Better Auth, made on first use | Sonnet A |
| `src/app/api/auth/[...all]/route.ts` | Better Auth's routes | Sonnet A |
| `src/lib/account-client.ts` | What the screen calls: `signIn`, `watchAccount`, … Downloaded after the review page is ready | Sonnet A |
| `src/lib/use-account.ts` | `useAccount(loginOn)`: who is logged in. Called once, in `app-shell.tsx` | Opus |
| `src/lib/use-part.ts` | `usePart(needed, load)`: downloads a part of the app later, and tries again if that fails | Opus |
| `scripts/db-setup.ts` | `npm run db:setup`: makes the tables. Safe to run twice | Sonnet A |
| `src/accounts/chat-crypto.ts` | `seal`, `open` (AES-256-GCM) | Sonnet B |
| `src/accounts/chat-store.ts` | Reads and writes the `chat` table | Sonnet B |
| `src/accounts/chat-routes.ts`, `src/app/api/chats/route.ts`, `src/app/api/chats/[id]/route.ts` | The chats API | Sonnet B |
| `src/accounts/chat-live.ts` | Joins the chats API to the real login, database and limits | Sonnet B |
| `src/lib/saved-chat.ts` | `toSaved(chat)`, `fromSaved(data)`, the Zod shape | Sonnet B |
| `src/lib/saved-chats-sync.ts` | Loads, saves and deletes chats while logged in. Plain code, tested without React | Sonnet B |
| `src/lib/use-saved-chats.ts` | The React hook around it: `{ status, saveNow }` | Sonnet B |
| `src/lib/chats.ts` | Two new actions: `load` and `reset` | Sonnet B |
| `src/components/account/*` | The login card, the sidebar account button | Haiku A |
| `src/app/reset-password/page.tsx`, `src/app/auth/done/page.tsx` | The two small pages | Haiku A |
| `src/components/about/*` | The About page | Haiku B |
| `src/components/app-shell.tsx`, `src/app/page.tsx`, `src/components/info-page.tsx` | Joining it all | Opus |
| `src/components/save-note.tsx` | The line that says where the chats are | Opus |
| `src/components/first-page.tsx` | Opens the About page for `/?page=about`, without showing the review page first | Opus |
| `tests/e2e/account.spec.ts` | The whole login journey in a real browser. Its first lines say how to run it | Opus |

## Server rules

**Better Auth options**
- Base path `/api/auth`. `pg` pool on the pooled address, `max: 5`, made on first use, so `next build` works without keys.
- `emailAndPassword`: `requireEmailVerification: true`, password 10 to 128 characters, `revokeSessionsOnPasswordReset: true`,
  reset link valid 30 minutes, used once. Our own `password.hash` and `password.verify`.
- `emailVerification`: sent on sign-up, valid 1 hour, `autoSignInAfterVerification: false`. The link only confirms the
  email. The person then logs in with their password. A link that logged a browser in would log it into the account of
  whoever sent the link.
- The answer to sign-up and to forgot password is the same whether the email exists or not. An existing owner gets
  a "someone tried to sign up with your email" email. A changed password sends a "your password was changed" email.
- Emails go out after the answer (`after` from `next/server`, through `advanced.backgroundTasks`, and `inBackground` for
  the verification email, which Better Auth would otherwise wait for), so the time taken does not give away whether an
  account exists.
- The newest sign-up for an email that nobody confirmed **replaces** the older one (the older account is deleted before
  the new one is made). The new person gets their own password and their own link, and the older link stops working. So
  a stranger who signs up first with someone's email gets nothing from it.
- A Google login that Google says has a confirmed email also deletes an unconfirmed account in its way (`mapProfileToUser`).
  A Google or GitHub login whose email the provider does NOT confirm makes no account (`user.validateUserInfo`,
  error `email_not_verified`).
- Links and logins may end only at our own pages: `/`, `/auth/done`, `/auth/done?window=small`, `/auth/done?from=email`,
  `/reset-password`. Anything else in `callbackURL`, `redirectTo`, `errorCallbackURL` or `newUserCallbackURL` is a `403`
  (Better Auth 1.7.30 turns `/..//evil.example` into a redirect to another site).
- Reset tokens are stored hashed (`verification.storeIdentifier: "hashed"`). A reset ends every other reset link that is still out.
- Routes the app never uses are switched off (`disabledPaths`: update-user, change-password, list-sessions, link-social and
  the like). The app does use `/list-accounts`.
- Sign-up refuses a name over 100 letters and any `image`. The screen cuts the name to 100.
- The greeting in an email uses the name only when it looks like a name (letters, up to 4 words, 40 characters).
  Otherwise it is "Hi,". The email goes to somebody else, and a name with a web address would be our own mail carrying
  a stranger's message.
- Better Auth's log keeps the message and drops the details (a database error can hold an email).
- Google and GitHub with PKCE and state (Better Auth does this). Store no OAuth tokens we do not need; encrypt what is stored.
- A Google or GitHub login never joins an account that was made another way. The person logs in the way they did the first time, or uses Forgot password.
  Never a way to take over an account someone else pre-registered: an unconfirmed account is replaced by the next sign-up and by a Google login that
  proves the email, and its link and password stop working. (`disableImplicitLinking`, with `requireLocalEmailVerified` as a second lock.)
  The reason: a stranger signs up with the owner's email, the owner opens our real confirmation email, and the account is
  then confirmed with the stranger's password. If Google could join it, that password would still open it. Forgot password
  ends the stranger's password and sessions.
- A sign-up deletes the waiting (unconfirmed) account of that email in one statement, and only when Better Auth will not refuse the
  sign-up (a good name, a password of 10 to 128 characters, and a way to send email). A refused sign-up deletes nothing, and a link opened at the same
  moment cannot lose a confirmed account.
- Session: 7 days, renewed daily. `cookieCache`: on, 300 seconds, `strategy: "jwt"`.
- `deleteUser` on. Password users type their password. Others need a login from the last day.
- Telemetry off. Cookies HttpOnly, SameSite=Lax, Secure in production.
- On Vercel the visitor's address comes from `x-vercel-forwarded-for` only.

**Rate limits**

| What | Each visitor | Each email |
|---|---|---|
| Log in | 10 in a minute | 10 in 15 minutes from one address, and 100 in 15 minutes from everywhere together. The first is per address, so a stranger cannot lock the owner out from somewhere else |
| Sign up | 5 in 10 minutes | Emails sent because of it (to the owner, or a new confirmation link): 3 in an hour from one address, and 10 in an hour from everywhere together. Over that the answer is the same and no email goes |
| Forgot password | 5 in 10 minutes | 3 in 30 minutes (the life of a link, so one working link is always in the inbox). Over that, the same "check your email" answer, and no email |
| Reset password | 10 in 10 minutes | |
| Send the verification email again | 3 in 10 minutes | 3 in an hour from one address, silent as above |
| Delete account | 5 in 10 minutes | |
| Everything else under `/api/auth` | 100 in a minute, all of it together: a made-up path counts with the rest, whatever window Better Auth gives it | |
| `/api/chats` | | 120 in a minute per user |
| `/api/review` | 30 in an hour (as before, now shared through Redis) | |

Emails and addresses are never put in Redis as they are: the key holds an HMAC of them. If Redis fails, use memory.
Never let a Redis error stop a review or a login.

**The `chat` table**

```sql
CREATE TABLE IF NOT EXISTS chat (
  user_id    text        NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  id         text        NOT NULL,
  data       text        NOT NULL,  -- "v1." + base64url(iv) + "." + base64url(tag) + "." + base64url(ciphertext)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS chat_user_updated ON chat (user_id, updated_at DESC);
```

The encryption also covers `user_id + ":" + id` (as additional data), so a row copied to another user cannot be opened.

**The chats API.** Every route: log in first (read the session from the database, not from the JWT, so a logged-out
device stops at once), then use only that user's rows. Never log a body.

| Route | Answer |
|---|---|
| `GET /api/chats` | `200 { chats: SavedChat[] }`, newest first, at most 100. A row that cannot be opened is skipped, not an error |
| `PUT /api/chats/{id}` with `{ chat: SavedChat }` | `204`. `400` wrong shape, `413` over 400 KB, `409` when the user already has 100 chats |
| `DELETE /api/chats/{id}` | `204`, also when it was already gone |
| Not logged in | `401`. Accounts not set up: `503` |

`PUT` and `DELETE` also check that the `Origin` header is our own site (`403`). Every answer has `Cache-Control: no-store`.

## Saving on the screen

- **What is saved:** `id`, `text`, `turns`, `result`, `draft`, `tab`, `reply`. Not: pending requests, errors, `updating`.
  A chat with a result comes back as `done`, without one as `editing`. `round` and `seenRound` come back equal, so no
  "new result" dot.
- **When:** 1.5 seconds after a chat changed, and only if its saved part changed. Never while a review is running, and
  never an empty chat.
- **Logging in:** the chats already open in the tab are kept, on top, and saved. The account's chats come after them.
  If the open chat is empty it stays open. The same chat id is never shown twice.
- **`FIRST_CHAT_ID` is the same in every tab.** It must be saved under a fresh id, or it would overwrite last week's chat.
- **Deleting a chat** deletes it on the server. Undo saves it again.
- **Logging out** waits for the last save (4 seconds at most), then clears every chat from the screen, so the next
  person on a shared computer sees nothing.
- **If saving fails,** keep trying (2, 4, 8, up to 60 seconds) and say so. Never lose what is on screen.
- **If the login is gone** (it ran out, or was ended on another device), the chats leave the screen and a message says
  **You were logged out** "Log in to see your chats again."
- **Google login opens in a small window,** because leaving the page would lose a guest's chats. The window ends at
  `/auth/done?window=small`, which tells the first tab through a `BroadcastChannel` named `briefready-account` and
  closes. If the browser blocks the small window, the login card asks first: allow small windows and try again, or go on
  in this tab (that clears the chats in this tab).
- **The link in the sign-up email** ends at `/auth/done?from=email`, in a tab of its own. It only confirms the email and
  logs nobody in. The page says **Your email is confirmed.** with the line "Go back to the BriefReady tab and log in, or
  log in here." and a link to `/?page=about#login-card`, a full-width blue **Log in** button. An expired or wrong link says **This link doesn't work any more.** The
  tab then sends a `confirmed` message (only the word, nothing else). The first tab does not log in by itself: its login
  card, if it is on "check your email", shows the heading **Log in with your password.** and the line **An email was
  confirmed in another tab. If it was yours, log in with your password.** with the email still filled in, and the
  password box empty. The line does not name the email, because the card cannot know which address was confirmed. A link that logged the browser in would log it into the account of
  whoever sent the link.

**The line at the bottom of the sidebar** (on a phone: under the Chat select, only when logged in). It must always be true.

| When | Words |
|---|---|
| Guest | "Chats stay in this tab. Refreshing clears them." With login switched on, also the button **Log in to keep them** |
| Logged in, fetching the chats | "Loading your chats…" |
| A change is waiting or on its way | "Saving…" |
| All saved | "Saved to your account." |
| The server or the network failed | "Not saved yet. Trying again." |
| 100 chats already | "Your account is full. Delete a chat to save new ones." |
| The server will not take one chat | "One chat can't be saved. It may be too long." |
| The login is gone | "You were logged out. Log in again to save your chats." |

## What the screen calls (`src/lib/account-client.ts`)

```ts
watchAccount(onChange: (account: Account) => void): () => void   // Account: { user, loading, refresh() }
signIn(input: { email: string; password: string }): Promise<AccountOutcome>
signUp(input: { name: string; email: string; password: string }): Promise<AccountOutcome>
signInWith(provider: "google" | "github"): Promise<AccountOutcome>
requestReset(email: string): Promise<AccountOutcome>
resetPassword(input: { token: string; password: string }): Promise<AccountOutcome>
resendVerification(email: string): Promise<AccountOutcome>
signOut(): Promise<AccountOutcome>
deleteAccount(input: { password?: string }): Promise<AccountOutcome>
```

None of them throws. `AccountOutcome` is `{ ok: true } | { ok: false; code: AccountErrorCode; message: string }`, and
`message` is ready to show.

## The words on the login card

| Where | Words |
|---|---|
| Tabs | **Log in** · **Sign up** |
| Under the title | Log in: "Welcome back. Your chats are waiting." Sign up: "Save your chats and pick them up on any device." |
| Google, GitHub | Continue with Google · Continue with GitHub, then "or with your email" |
| Fields | Name · Email · Password (with a Show / Hide button). Sign up hint: "At least 10 characters." |
| Main button | Log in → "Logging in…" · Sign up → "Creating your account…" |
| Link | Forgot password? |
| After sign-up | **Check your email** "Open the email we send to {email} to finish. We send only a few an hour to one address, so if nothing comes, try again in an hour." Button: Send it again |
| Forgot password | **Forgot your password?** "Type your email and we'll send you a link to set a new one." Button: Send the link |
| After that | **Check your email** "If {email} has an account, a link is on its way. It works for 30 minutes." |
| New password page | **Set a new password**: New password · Type it again · Save password. Then "Password changed. Log in with your new password." |
| Wrong login | "That email and password don't match." |
| Not verified yet | "Open the link in your email first." with Send it again |
| After the link in the email (another tab) | Heading "Log in with your password." Line "An email was confirmed in another tab. If it was yours, log in with your password." |
| Google or GitHub, email already has an account made another way (`error=account_not_linked`) | "This email already has an account here, made another way. Log in the way you did the first time, or use Forgot password." |
| Google or GitHub, email not confirmed by the provider (`error=email_not_verified`) | "That email is not confirmed with Google or GitHub yet. Confirm it there, then try again." |
| Google or GitHub, any other failure | "That didn't work. Close this window and try again." (small window), or "That didn't work. Please try again." (normal tab) |
| Small window blocked by the browser | "Your browser blocked the small login window." with "Go on in this tab" |
| Too many tries | "Too many tries. Please wait a few minutes and try again." |
| No keys yet | "Login is being set up. You can use BriefReady without it." |
| Under the card, always | "No account needed to review a message. If you log in, your chats are saved, encrypted, and you can delete them any time." |
| Logged in | The name and email, "Your chats are saved to this account.", buttons: Go to my chats · Log out · Delete account |
| Delete account | "This deletes your account and every saved chat. It can't be undone." (password box if they have one) Delete everything · Keep my account |

## Switching it on

Do this once. It takes about 30 minutes, and everything here has a free plan. Websites move their buttons around: if a
name below is not there, look for the thing it describes.

**Never** put a key in a chat, a screenshot, a commit or this file. Keys go in two places only: `.env.local` on your
laptop, and Environment Variables on Vercel. If a key gets out, make a new one and delete the old one.

### 1. Open `.env.local`

It is in the project folder. If it is missing, copy `.env.example` and name the copy `.env.local`. Each step below fills
in a line of it. Write the value right after the `=`, with no spaces.

Check your Node version too: `node --version`. It must be 24.7 or newer.

### 2. The database (Neon)

1. Go to https://console.neon.tech and make an account.
2. Make a project. Any name is fine. Choose the region closest to your users.
3. In the project, click **Connect**.
4. Leave **Connection pooling** on.
5. Copy the connection string. It starts with `postgresql://`, and it has `-pooler` in it.
6. Paste it after `DATABASE_URL=`.

### 3. The two secrets

Run this in a terminal. It prints two lines.

```
node -e "const r=()=>require('crypto').randomBytes(32).toString('base64');console.log('BETTER_AUTH_SECRET='+r()+'\nCHATS_KEY='+r())"
```

1. Copy both lines into `.env.local`, over the two empty ones.
2. Set `BETTER_AUTH_URL=http://localhost:3000`.
3. Keep a copy of `CHATS_KEY` somewhere safe, such as a password manager. **If it is lost or changed, the chats saved so
   far can never be read again.**

### 4. Emails (Gmail)

The site sends its emails from a Gmail account. A personal account works. A school or work account often does not.

1. Turn on **2-Step Verification** first: https://myaccount.google.com/security. Without it, Google gives no app password.
2. Go to https://myaccount.google.com/apppasswords.
3. Type a name, such as BriefReady, and create it.
4. Google shows 16 letters, once. Copy them. The spaces do not matter.
5. Put the Gmail address after `GMAIL_USER=` and the 16 letters after `GMAIL_APP_PASSWORD=`.

If you change your Google password, the app password stops working. Make a new one then.

On a laptop you can skip this step: the emails are printed in the terminal instead.

### 5. Log in with Google

1. Go to https://console.cloud.google.com and make a project (the project list is at the top of the page).
2. Open the menu and find **Google Auth Platform** (it was called "OAuth consent screen" before).
3. Google asks about the app first. App name: BriefReady. Choose your email. For the audience, choose **External**. Do not
   add a logo: a logo means Google has to check the app.
4. Open **Clients** and click **Create client**. Type: **Web application**.
5. Under **Authorized redirect URIs**, add these two. They must match exactly, with no `/` at the end:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://tryhackme-eosin.vercel.app/api/auth/callback/google`
6. Click **Create**. Copy the client ID and the client secret **now**: Google shows the whole secret only once.
7. Put them after `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=`.
8. Open **Audience**. A new app is in **Testing**, which is for the people you list under **Test users**. Add your team
   there to try it. When it works, click **Publish app**, so that everyone can log in. We only ask for the name, the
   email and the picture, which are Google's basic permissions.

"redirect_uri_mismatch" means the address in step 5 is not exactly the same. A change there can take a few minutes, sometimes hours.

**GitHub (optional).** On GitHub: Settings, Developer settings, OAuth Apps, New OAuth App. Callback address:
`http://localhost:3000/api/auth/callback/github`. A GitHub app has one callback address, so make a second app for the
live site, with `https://tryhackme-eosin.vercel.app/api/auth/callback/github`. Leave the keys empty to have no GitHub button.

### 6. Shared limits (Upstash, optional)

Without this, each server counts tries in its own memory. That works, but the count starts again when a server restarts.

1. Go to https://console.upstash.com and make an account.
2. Open **Redis** and click **Create Database**. Any name. Choose the region closest to your users.
3. On the database's page, find the **REST** part. It has an `https://` address and a token.
4. Put them after `UPSTASH_REDIS_REST_URL=` and `UPSTASH_REDIS_REST_TOKEN=`. Not the address that starts with `redis://`.

### 7. Make the tables

```
npm run db:setup
```

It ends with **Done.** Running it twice is safe. If a key is missing or wrong, it says which one.

Now run `npm run dev`, open http://localhost:3000 and click **Log in**. Sign up, open the link in the email, write a
chat, refresh the page. The chat is still there.

### 8. The live site (Vercel)

1. Open the project on Vercel, then **Environment Variables**.
2. Add every key you filled in above, with the same names and values. Two things are different:
   - `BETTER_AUTH_URL` is `https://tryhackme-eosin.vercel.app`
   - the GitHub keys, if you use them, are those of the second GitHub app
3. Choose the **Production** environment only. Test links that Vercel makes for other branches then stay guest-only.
   Login would not work there anyway: Google sends people back to the live address.
4. `CHATS_KEY` must be the same on the laptop and on Vercel if both use the same database.
5. In the project's settings, find **Node.js Version**. Choose 24.x or newer.
6. **Deploy again.** Open **Deployments**, click the three dots beside the newest one, then **Redeploy**. Adding a key
   changes nothing until you do this.
7. Open the live site in a private window and sign up with an email you have not used yet.

### If something is wrong

| What you see | What to check |
|---|---|
| "Login is being set up" | One of `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CHATS_KEY` is missing, or `CHATS_KEY` is not the exact line from step 3. On Vercel: was it deployed again? |
| Only Google, no email and password | `GMAIL_USER` or `GMAIL_APP_PASSWORD` is missing |
| "Something went wrong" on every login | The tables are missing (step 7), or Node is older than 24.7 |
| No email arrives | Look in spam. Then make a new app password |
| Google opens and shows an error | The redirect address (step 5), or your email is not a test user yet |

To switch login off again, delete `DATABASE_URL` on Vercel and deploy again. The saved chats stay in the database.

## Known limits

Things that are true, and that we chose not to close.

- **Someone can find out whether an email has an account.** Sign up with it and a made-up password, then log in with that
  password: a new email answers "Open the link in your email first.", an existing one "That email and password don't
  match." The owner does get an email about the sign-up. Closing this would remove the helpful "Open the link in your
  email first."
- **If the database is down, Log out says it worked** and removes the cookies, but the session row stays valid for up to
  7 days. Someone who kept a copy of the cookie could use it when the database is back.
- **A stranger can replace an unconfirmed account over and over** (5 sign-ups in 10 minutes from one address), so
  that person's confirmation link dies. Nobody has lost anything: the account was never confirmed.
- **Emails about one address are limited** (3 in an hour from one address, 10 from everywhere). A person who signs up,
  asks for the link twice and signs up again within the hour may have to wait.
- **A stranger with several addresses can still use up the 10 emails an hour for one email.** That person can use Google, or wait an hour.
- **Someone who signed up with a password cannot use Google for that same account.** The login ends with
  `account_not_linked`. They log in with their password, or use Forgot password.
