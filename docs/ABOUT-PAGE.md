# The landing page and the login pages

Updated 16 December. The landing page is what a visitor sees at `/`. It says how BriefReady helps and what it gives, and the
login and sign-up buttons are at the top right. The app itself is at `/app` and only opens for people who are logged in
(`docs/ACCOUNTS.md`). A person who is already logged in who opens `/`, `/login` or `/signup` goes straight to `/app`.

Honesty rule of this product: never claim something that is not true. The page does not talk about how BriefReady is built:
no system picture, no list of tools.

## `/` (`src/components/landing/landing-page.tsx`)

Mostly server components. Content width `max-w-6xl`, `py-16 lg:py-24` between sections, `scroll-mt-20` on the anchors.

1. **Header** (sticky, white with blur, border below; `landing/site-header.tsx`): the brand on the left. On a laptop the links
   **Features** (`#features`), **How it works** (`#how`) and **Who it's for** (`#who`) in the middle. On the right: **Log in**
   (plain, `/login`) and **Sign up** (blue button, `/signup`). On a phone the middle links go and both buttons stay.
2. **Hero:** the idea in one `h1`, one short text, and two buttons: **Get started free** (`/signup`) and **See how it works** (`#how`).
   On a laptop the product picture sits on the right (a real review of "Build a modern website quickly": Confirmed, Unclear and
   Missing, and the question it writes). One column on a phone. Words in `about/opening.tsx`, picture in `about/example.tsx`.
3. **What you get** (`#features`, six cards, `about/benefits.tsx`): No more guessing · Proof for every point · Questions ready to send ·
   Know when to start · An editable brief · Your chats, saved.
4. **How it works** (`#how`, four numbered cards, `landing/how-it-works.tsx`): Paste the message · See what is clear · Ask better
   questions · Start with a clear brief.
5. **Who it is for** (`#who`, three tiles): Freelancers · Small teams · Clients.
6. **Your words stay yours** (`about/your-words.tsx`): the AI only suggests and our code checks every point; emails and phone numbers
   are hidden before the AI sees the message; only people who log in can use BriefReady, and their chats are saved encrypted and can
   be deleted; the message goes to Google Gemini on the free plan, so nothing secret should be pasted.
7. **A blue band:** "Ready for a clearer brief?" and **Create your free account** (`/signup`).
8. **Footer:** the brand and "Clearer conversations. Better projects."

## `/login` and `/signup` (`src/components/account/auth-page.tsx`)

The brand at the top left, linking to `/`. On a laptop two columns: a soft blue panel on the left ("Turn vague requests into clear
briefs." and three ticks) and the login card on the right. On a phone only the card. The card is `account/login-card.tsx`: Log in and
Sign up tabs, Google and GitHub (only the ones that are switched on), email and password, Forgot password, the 6-digit code step, and
the forgot and reset views. Its words are in `docs/ACCOUNTS.md`.

## The app (`/app`)

Like a chat app, in BriefReady's own colours. A 272px sidebar on the left: the brand, **New chat**, the list of chats, and at the
bottom left the profile button (name and email; a menu opens upwards with **Log out** and **Delete account**). On a phone a top bar
with a menu button opens the same sidebar as a drawer. One centred column on the right: the box for the client's message, then the
review, then the box for the client's reply.

## Look

The tokens in `src/app/globals.css`: `rounded-2xl`, `shadow-panel`, `text-ink`, `text-muted-foreground`, `bg-brand-soft`. Light theme
only. No text under 14px. Buttons at least 44px tall. Contrast at least 4.5:1. Icons from `lucide-react`. Motion only with
`motion-safe:`. No sideways scrolling at 360px.
