# Accounts and saved chats

Updated 16 December. BriefReady is for people who are logged in. Three things:

1. **An account:** sign up with a 6-digit code sent to the email, log in, Google and GitHub (OAuth 2.0), forgot password with a code.
2. **Saved chats:** the chats of a logged-in person are kept and come back next time.
3. **The pages:** `/` is the landing page for visitors (see `docs/ABOUT-PAGE.md`), `/login` and `/signup` hold the login card, `/app` is the app.

## The pages

| Address | Who sees what |
|---|---|
| `/` | The landing page for everyone. Logged in, its buttons say "Open the app" instead of Sign up |
| `/login`, `/signup` | The login card on its own page. A person who is logged in goes to `/`. Every login ends at `/` |
| `/app` | The app (chats on the left, profile at the bottom left). A visitor uses it as a guest |
| `/auth/done` | The end of the Google or GitHub window. Nothing else uses it |
| `POST /api/review` | `401` "Please log in to use BriefReady." for a visitor. `503` when the login cannot be checked |

The pages check the login on the server with `getSessionUser({ headers })`. It throws when the database is down: `/`, `/login` and
`/signup` then show the visitor page, and `/app` goes to `/login`.

## Decisions

| Question | Answer | Why |
|---|---|---|
| Is login needed to use BriefReady? | **Yes.** The AI is only used by people who are logged in | The owner's rule. It also keeps the free AI limit from being used up by strangers |
| Database | PostgreSQL on Neon | Deleting a user deletes their chats. Free plan: 1 GB, wakes up by itself |
| Login code | Better Auth 1.7 with its `emailOTP` plugin, inside our app | We do not write our own login security. Users stay in our own database |
| Confirming an email | A 6-digit code, 10 minutes, 5 tries, stored hashed. No links | A link in a mail can log a browser in as someone else. A code is typed by the person who has the mail open |
| Passwords | Hashed with Argon2id (19 MiB, 2 passes, 1 lane), from Node's own `crypto` | OWASP's first choice. A hash cannot be turned back into the password |
| Session | A random session id in the database, plus a 5-minute signed JWT, both in HttpOnly cookies | The JWT saves database reads. The database row lets us log a device out |
| Rate limits | Upstash Redis. Without it, memory | Counts are shared by all servers |
| Email | Gmail with an app password, through nodemailer | No new service to sign up for |
| Saved chats | Encrypted with AES-256-GCM before they reach the database | The client's words are private, even from someone who can read the database |

**Product rule 6 becomes:** the client's text is never logged. It is stored only for people who log in, encrypted,
and they can delete it.

With no keys, the app cannot be used: the login card says **"Login is not switched on yet."** (how to add the keys: "Switching it on", at the end).

## Keys (`.env.local` on a laptop, Environment Variables on Vercel)

| Name | What it is |
|---|---|
| `DATABASE_URL` | Neon connection string (the pooled one) |
| `BETTER_AUTH_SECRET` | 32 random bytes. Signs the cookies |
| `BETTER_AUTH_URL` | `http://localhost:3000`, or the live address |
| `CHATS_KEY` | 32 random bytes in base64. Encrypts the saved chats. If it is lost, saved chats cannot be read |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Optional |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub sign-in. Optional |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Sends the codes. Needed for email sign-up and forgot password. Also read as `G_MAIL_ID`, `APP_PASSWORD` (the names the team already uses) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile, the robot check on sign up and forgot password. Optional. See "Cloudflare Turnstile" below |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits. Also read as `KV_REST_API_URL`, `KV_REST_API_TOKEN` (Vercel's names) |

`accountsReady` = `DATABASE_URL`, `BETTER_AUTH_SECRET` and a valid `CHATS_KEY` are set.
Email login is on when `accountsReady` and Gmail is set (on a laptop, without Gmail, the code mail is printed in the
terminal instead; never in production). When it is off, the server refuses email sign-ups too, not only the form: nobody
could confirm an account. Google and GitHub are each on when `accountsReady` and both their keys are set.

Login needs **Node.js 24.7 or newer** (Argon2id is new in Node's `crypto`).

## Files

| File | What it does |
|---|---|
| `src/lib/account-types.ts` | The types both halves share, and `CODE_LENGTH = 6` |
| `src/accounts/config.ts` | Reads the keys. `loginMethods()`, `accountsReady()` |
| `src/accounts/password.ts` | `hashPassword`, `verifyPassword` (Argon2id) |
| `src/accounts/limiter.ts` | `hit(key, {max, windowSeconds})`: Redis, or memory |
| `src/accounts/email.ts` | `sendEmail`, `confirmCodeMail`, `resetCodeMail`, `passwordChangedMail` |
| `src/accounts/auth.ts` | `getAuth()`: Better Auth, made on first use. `getSessionUser()`. The before-hook with our checks |
| `src/app/api/auth/[...all]/route.ts` | Better Auth's routes |
| `src/lib/account-client.ts` | What the screen calls: `signUp`, `confirmEmail`, `resendCode`, `signIn`, `requestReset`, `resetPassword`, `watchAccount`, … |
| `src/lib/use-account.ts` | `useAccount(loginOn)`: who is logged in |
| `scripts/db-setup.ts` | `npm run db:setup`: makes the tables. Safe to run twice |
| `src/accounts/chat-*.ts`, `src/app/api/chats/**` | Encryption, storage and the chats API |
| `src/lib/saved-chat.ts`, `saved-chats-sync.ts`, `use-saved-chats.ts` | Loads, saves and deletes chats while logged in |
| `src/components/account/*` | The login card (`login-card.tsx`, `auth-page.tsx`), the profile menu, the delete-account dialog, the Google/GitHub end page |
| `src/app/login`, `src/app/signup`, `src/app/app`, `src/app/auth/done` | The pages |
| `src/components/app-shell.tsx`, `save-note.tsx` | The app's sidebar, and the line that says where the chats are |
| `tests/e2e/account.spec.ts` | The whole way in a real browser. Its first lines say how to run it |
| `tests/e2e/fixtures.ts` | Makes one real test account for the other browser tests and fakes `/api/chats` |

## Server rules

**Better Auth options**
- Base path `/api/auth`. `pg` pool on the pooled address, `max: 5`, made on first use, so `next build` works without keys.
- `emailAndPassword`: `requireEmailVerification: true`, password 10 to 128 characters, `revokeSessionsOnPasswordReset: true`.
  Our own `password.hash` and `password.verify`.
- `emailOTP` plugin: 6 digits, 10 minutes, 5 tries, `storeOTP: "hashed"`, `disableSignUp`, `overrideDefaultEmailVerification`,
  `sendOnSignUp`, `sendOnSignIn`, `autoSignInAfterVerification`.
- **A code only confirms an account together with ITS password.** The screen sends the password with the code, and our
  before-hook checks it against the stored hash of that unconfirmed account before the code is used up. Otherwise a
  stranger who signs up again with someone's email, between the owner's sign-up and the owner typing the code, would get an account
  confirmed with the stranger's password. A wrong password gets the same answer as a wrong code (`INVALID_OTP`).
- Sign-up with the email of a **confirmed** account: `EMAIL_TAKEN`. With an unconfirmed one: the newer sign-up **replaces** the older
  (the older account is deleted first), with its own password and its own code.
- Log in with the right password before confirming: `403 EMAIL_NOT_VERIFIED`, and a new code is mailed.
- Forgot password with an email that has no account: `EMAIL_NOT_REGISTERED` (the owner asked for this). With an account: a code is
  mailed. The reset changes the password, ends every other session and mails "your password was changed". The screen then logs in
  with the new password. A Google-only account that does this gets a password too.
- A new confirmation code can be asked for only with type `email-verification`, and is sent only to an unconfirmed account.
- Emails go out after the answer (`after` from `next/server`, through `advanced.backgroundTasks`). In the mail logs we write
  `[email] <kind>: accepted N, rejected N`, never an address, a code or a name.
- A Google login that Google says has a confirmed email also deletes an unconfirmed account in its way. A Google or GitHub login
  whose email the provider does NOT confirm makes no account (error `email_not_verified`).
- Logins may end only at our own pages: `/`, `/app`, `/auth/done`, `/auth/done?window=small`. Anything else in `callbackURL`,
  `redirectTo`, `errorCallbackURL` or `newUserCallbackURL` is a `403`.
- Routes the app never uses are switched off (`disabledPaths`): the link routes (`/request-password-reset`, `/reset-password`,
  `/verify-email`, `/send-verification-email`), `/sign-in/email-otp`, `/email-otp/check-verification-otp`,
  `/forget-password/email-otp`, `/email-otp/request-email-change`, `/email-otp/change-email`, update-user, change-password,
  list-sessions, link-social and the like. The app does use `/list-accounts`.
- Sign-up refuses a name over 100 letters and any `image`.
- The greeting in a mail uses the name only when it looks like a name (letters, up to 4 words, 40 characters). Otherwise it is "Hi,".
- Google and GitHub with PKCE and state (Better Auth does this). No OAuth tokens are kept.
- A Google or GitHub login never joins an account that was made another way (`disableImplicitLinking`, with
  `requireLocalEmailVerified` as a second lock). The person logs in the way they did the first time, or uses Forgot password.
- Session: 30 days, renewed daily (stays logged in until Log out). `cookieCache`: on, 300 seconds, `strategy: "jwt"`. The pages read the session from the database.
- `deleteUser` on. Password users type their password. Others need a login from the last day.
- Telemetry off. Cookies HttpOnly, SameSite=Lax, Secure in production.
- On Vercel the visitor's address comes from `x-vercel-forwarded-for` only.

**Rate limits**

| What | Each visitor (address) | Each email |
|---|---|---|
| Log in | 10 in a minute | 10 in 15 minutes from one address, and 100 in 15 minutes from everywhere together |
| Sign up | 10 in 10 minutes | Codes: 5 in 30 minutes from one address, 15 from everywhere. Sign up and "Send a new code" share this count |
| Send a new code | 5 in 10 minutes | The same count as sign up |
| Confirm with a code | 20 in 10 minutes | 5 tries for each code |
| Forgot password | 10 in 10 minutes | Codes: 5 in 30 minutes from one address, 15 from everywhere (its own count) |
| Reset with a code | 20 in 10 minutes | 5 tries for each code |
| Codes sent by a log in | | A backstop of 15 in 30 minutes |
| Delete account | 5 in 10 minutes | |
| Everything else under `/api/auth` | 100 in a minute, all of it together | |
| `/api/chats` | | 120 in a minute per user |
| `/api/review` | 30 in an hour | |

Over a limit the answer is `429`, never a made-up "sent". Emails and addresses are never put in Redis as they are: the key
holds an HMAC of them. If Redis fails, use memory. Never let a Redis error stop a review or a login.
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
  A chat with a result comes back as `done`, without one as `editing`.
- **When:** 1.5 seconds after a chat changed, and only if its saved part changed. Never while a review is running, and
  never an empty chat.
- **Opening the app:** the account's chats are loaded. An empty chat that is open stays open. The same chat id is never shown twice.
- **`FIRST_CHAT_ID` is the same in every tab.** It must be saved under a fresh id, or it would overwrite last week's chat.
- **Deleting a chat** deletes it on the server. Undo saves it again.
- **Log out** (profile menu, bottom left) waits for the last save (4 seconds at most), signs out and goes to `/`.
  **Delete account** asks for the password (if the account has one), deletes the account and every chat, and goes to `/`.
- **If saving fails,** keep trying (2, 4, 8, up to 60 seconds) and say so. Never lose what is on screen.
- **If the login is gone** (it ran out, or was ended in another tab or device), the app goes to `/login`. A failed check
  (network, a server error) keeps the person as they were: only the server saying "nobody" ends the session on screen.
- **Google and GitHub open in a small window** from the login card. The window ends at `/auth/done?window=small`, which tells the first
  tab through a `BroadcastChannel` named `briefready-account` and closes; the first tab then goes to `/app`. If the browser blocks
  the small window, the card offers to go on in the same tab (it ends at `/app`).

**The line above the profile button** (only when there is something to say). It must always be true.

| When | Words |
|---|---|
| Fetching the chats | "Loading your chats…" |
| A change is waiting or on its way | "Saving…" |
| The server or the network failed | "Not saved yet. Trying again." |
| 100 chats already | "Your account is full. Delete a chat to save new ones." |
| The server will not take one chat | "One chat can't be saved. It may be too long." |
| The login is gone | "You were logged out. Log in again to save your chats." |

## What the screen calls (`src/lib/account-client.ts`)

```ts
signUp({ name, email, password })              // ok = a 6-digit code was emailed
confirmEmail({ email, code, password })        // ok = email confirmed AND logged in
resendCode(email)                              // ok = a new sign-up code was emailed
signIn({ email, password })                    // ok = logged in. code "not_verified" = password right, email not confirmed, a new code was just emailed
requestReset(email)                            // ok = code emailed. code "not_registered" for an unknown email
resetPassword({ email, code, password })       // ok = password changed AND logged in with it
signInWith(provider, sameTab?)   signOut()   deleteAccount({ password? })   watchAccount(onChange)   finishSignIn(smallWindow)
```

None of them throws. `AccountOutcome` is `{ ok: true } | { ok: false; code: AccountErrorCode; message: string }`, and
`message` is ready to show. After `ok` from `confirmEmail`, `signIn`, `resetPassword` or the Google window, the screen goes to `/app`.

## The words on the login card

| Where | Words |
|---|---|
| Tabs | **Log in** · **Sign up** |
| Titles | "Log in to BriefReady" · "Create your account" |
| Google, GitHub | Continue with Google · Continue with GitHub, then "or" |
| Fields | Username (sign up only) · Email · Password (with a Show / Hide button). Sign up hint: "At least 10 characters." |
| Link | Forgot password? |
| After sign-up, or a login that says `not_verified` | **Check your email** "We sent a 6-digit code to {email}. It works for 10 minutes. Look in spam too." One field, "6-digit code". Buttons: Confirm and log in · Send a new code (30 second wait) · Use a different email |
| Forgot password | **Forgot your password?** "Type your email and we will send you a code to set a new password." Button: Send code |
| Unknown email | "This email isn't registered. Please sign up first." with a Sign up link |
| Reset | **Set a new password**: the code, New password, Change password and log in |
| Email already has an account | "This email already has an account. Please log in." |
| Not verified yet | "Confirm your email first. We sent you a new code." |
| Wrong code | "That code isn't right. Check the email and try again." |
| Old code | "That code no longer works. Press Send a new code." |
| Wrong login | "That email and password don't match." |
| Google or GitHub, email already has an account made another way (`error=account_not_linked`) | "This email already has an account here, made another way. Log in the way you did the first time, or use Forgot password." |
| Google or GitHub, email not confirmed by the provider (`error=email_not_verified`) | "That email is not confirmed with Google or GitHub yet. Confirm it there, then try again." |
| Google or GitHub, any other failure | "That didn't work. Close this window and try again." (small window), or "That didn't work. Please try again." (normal tab) |
| Small window blocked by the browser | "Your browser blocked the small login window." with "Go on in this tab" |
| Too many tries | "Too many tries. Please wait a few minutes and try again." |
| No keys yet | "Login is not switched on yet." |
| Delete account (profile menu) | "Your account and all your chats are deleted for good." (password box if they have one) |

## Cloudflare Turnstile

Turnstile is a check that stops robots. It runs on **sign up** and **forgot password**, the two places that send an email
to any address a visitor types. A visitor ticks a small box (or passes it silently) before the request is sent.

- Two keys: `TURNSTILE_SITE_KEY` (shown on the page) and `TURNSTILE_SECRET_KEY` (checked on the server, never shown).
- Get them free at https://dash.cloudflare.com: **Turnstile**, **Add widget**. Add the hostnames `localhost` and your
  live address.
- The same two keys must be on Vercel, in Environment Variables, as on the laptop.
- Without both keys the check is off, and the site works exactly as before, with no box.
- To try it without a real widget, Cloudflare has public test keys:
  - site key `1x00000000000000000000AA`, secret key `1x0000000000000000000000000000000AA`: always passes
  - secret key `2x0000000000000000000000000000000AA`: always fails
- A Turnstile token works once and for 5 minutes.

We do not put Cloudflare's CDN in front of the site. That would need our own domain, Vercel already has a CDN, and our
limits read the visitor's address as Vercel sees it.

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

The site sends its codes from a Gmail account. A personal account works. A school or work account often does not.

1. Turn on **2-Step Verification** first: https://myaccount.google.com/security. Without it, Google gives no app password.
2. Go to https://myaccount.google.com/apppasswords.
3. Type a name, such as BriefReady, and create it.
4. Google shows 16 letters, once. Copy them. The spaces do not matter.
5. Put the Gmail address after `GMAIL_USER=` and the 16 letters after `GMAIL_APP_PASSWORD=`.

If you change your Google password, the app password stops working. Make a new one then.

On a laptop you can skip this step: the emails are printed in the terminal instead.

### 4b. Robot check (Turnstile, optional)

Skip this to run without it. To switch it on, make the two Turnstile keys and put them after `TURNSTILE_SITE_KEY=` and
`TURNSTILE_SECRET_KEY=`. Steps are in "Cloudflare Turnstile" above.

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

Now run `npm run dev`, open http://localhost:3000 and click **Sign up**. Sign up, type the 6-digit code from the email (on a laptop without Gmail, it is printed in the terminal), write a
chat, refresh the page. The chat is still there.

### 8. The live site (Vercel)

1. Open the project on Vercel, then **Environment Variables**.
2. Add every key you filled in above, with the same names and values. Two things are different:
   - `BETTER_AUTH_URL` is `https://tryhackme-eosin.vercel.app`
   - the GitHub keys, if you use them, are those of the second GitHub app
3. Choose the **Production** environment only. Test links that Vercel makes for other branches then stay switched off.
   Login would not work there anyway: Google sends people back to the live address.
4. `CHATS_KEY` must be the same on the laptop and on Vercel if both use the same database.
5. In the project's settings, find **Node.js Version**. Choose 24.x or newer.
6. **Deploy again.** Open **Deployments**, click the three dots beside the newest one, then **Redeploy**. Adding a key
   changes nothing until you do this.
7. Open the live site in a private window and sign up with an email you have not used yet.

### If something is wrong

| What you see | What to check |
|---|---|
| "Login is not switched on yet" | One of `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CHATS_KEY` is missing, or `CHATS_KEY` is not the exact line from step 3. On Vercel: was it deployed again? |
| Only Google and GitHub, no email and password | `GMAIL_USER` or `GMAIL_APP_PASSWORD` is missing |
| "Something went wrong" on every login | The tables are missing (step 7), or Node is older than 24.7 |
| No code arrives | Look in spam. Then make a new app password |
| Google opens and shows an error | The redirect address (step 5), or your email is not a test user yet |

Without these keys nobody can use the app (the login says it is not switched on). The saved chats stay in the database.

## Known limits

Things that are true, and that we chose not to close.

- **Anyone can find out whether an email has an account.** Sign up, forgot password and "Send a new code" answer plainly
  ("This email already has an account", "This email isn't registered"), because the owner asked for it. The per-visitor and
  per-email limits are the only protection.
- **A wrong code, a used-up code, and a right code with the wrong password all say "That code isn't right."** The screen
  cannot tell them apart, by design.
- **If the database is down, Log out says it worked** and removes the cookies, but the session row stays valid for up to
  7 days. Someone who kept a copy of the cookie could use it when the database is back.
- **A stranger can replace an unconfirmed account over and over** (10 sign-ups in 10 minutes from one address), so
  that person's code dies. Nobody has lost anything: the account was never confirmed.
- **Codes for one email are limited** (5 in 30 minutes from one address, 15 from everywhere). A person who asks for many
  new codes has to wait. A stranger with several addresses can use up the 15 for someone else's email for 30 minutes.
- **A reset also confirms an unconfirmed account.** This is safe, because only the owner of the inbox has the code.
- **Someone who signed up with a password cannot use Google for that same account.** The login ends with
  `account_not_linked`. They log in with their password, or use Forgot password.
- **In development, after you change `src/accounts/auth.ts`,** the pages and the API routes may each build their own copy for a
  moment. They share one database pool, and the old one closes after a minute.

## Tests

- `npx vitest run`: unit tests. `tests/unit/accounts/auth-flow.test.ts` needs `TEST_DATABASE_URL` (a throwaway database with the tables) and skips itself without it.
- `npx playwright test`: the browser tests. They need a server with login switched on and WITHOUT Gmail (the codes are printed in its terminal), and
  `MAIL_LOG` set to the file with that output. Without `MAIL_LOG` they skip themselves, so no mail is ever sent to the made-up addresses.
  `account.spec.ts` is the one test for the whole way: sign up, a wrong and a right code, the app, a review, a reply, reload, log out,
  forgot password (unknown and real email), a new password, delete account. The other tests log in with one account made through the API,
  and fake `/api/chats` and `/api/review`.
