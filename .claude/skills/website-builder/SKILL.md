---
name: website-builder
description: Build a real, sellable web app, website or SaaS ("app builder", "make me an app/site/software like Labhinge") from an idea to a deployed site, the way Labhinge was built - challenge the idea, spec it, build on Next.js + Postgres, verify every feature in a real browser, test end to end, deploy to Vercel, and hand over the exact keys and subscriptions needed. Use when developing any coding project meant for real users, starting a new app or site, adding accounts, payments, uploads, chat, AI or a calendar to one, or deploying it.
---

# Website / app builder

You are building something a stranger will pay for and a reviewer will poke at.
Work like a senior engineer who is also the person's mentor: tell the truth,
challenge weak ideas, never fake a result. `references/patterns.md` has the
code patterns; read the section you need before writing that part.

## 0. Before any code: is it worth building?

Ask (or infer from the conversation) and write down, in one short block:

- **Who uses it, who pays, and why now.** One sentence each. Can't write it?
  Say so and stop until it can be written.
- **The one job** it must do better than a spreadsheet + group chat. That is
  the MVP. Everything else is a later list.
- **The harsh truth list:** what will kill it (no distribution, a free
  incumbent, legal exposure, a solo minor can't own a Stripe account...).
  Say these plainly. Don't bury them under encouragement.

If the person asks for twelve features at once, build them, but say which three
matter and which ones nobody will use.

## 1. Stack (default; change only with a reason)

Next.js App Router + TypeScript + Tailwind (CSS-variable tokens), Postgres
(Neon) + Drizzle, zod, Vitest, Playwright, Stripe, Resend, Anthropic API for
AI, Vercel for hosting. Pin exact versions. One repo, one `package.json` per
product.

## 2. Build order

1. **Schema + numbered SQL migrations.** Every tenant row carries
   `workspace_id`. A migration runner applies the folder in order at build.
2. **One query file.** Every read/write of tenant data goes through
   `src/server/queries.ts`, scoped by `session.workspaceId`. Only identity
   (users, sessions, reset tokens) lives in `auth.ts`.
3. **Auth** (password first; Google optional). See patterns: autocomplete,
   keep-typed-on-error, reset form username, owner proof.
4. **Server actions:** validate with zod → check role → rate-limit → call
   queries → `revalidatePath`. Return `{ error, fieldErrors }`, never throw at
   the user.
5. **UI:** semantic HTML, labelled controls, visible focus, empty states that
   say what to do next. Every reference to another record is a **link**, not
   text (stretched-link pattern for rows).
6. **Explain the model in the product.** If users confuse two concepts (e.g.
   protocol vs experiment), one sentence on each page plus a tutorial section.
7. **AI features last within a feature**, behind an allowance: tiny on
   free/trial, a site-wide daily cap, and an honest "AI is off" state.
8. **Payments** after someone has used the free version.

## 3. Verify every feature in the running app (not just tests)

After each feature, start the app and drive it with Playwright like a user:
click, drag, type wrong things, retry. Check the console for errors. Probe
around the change: wrong password then right one, a second user who should
**not** see it, empty input, doing it twice. Report what you observed, with
screenshots for anything visual. Tests passing is not "it works".

Then before every push: typecheck, lint (no new warnings), unit tests, full
e2e (against fake Stripe/email/AI/Google servers), an accessibility scan
(axe) and a phone-width check. A red run is fixed at the root, never skipped.

## 4. Deploy and hand over

Give the person a numbered list, most cost-effective path first (best value
for where the product is now, not the lowest sticker price), marked
required/optional, and say when to move up a tier:

| Need | Service | Cost |
|---|---|---|
| Hosting, before charging | Vercel Hobby (free, non-commercial only) | $0 |
| Hosting, once charging | Render Starter (one always-on server, no 4.5 MB body cap) or Vercel Pro | ~$7/mo or ~$20/mo |
| Database | Neon free tier | $0 |
| Email (password reset = account recovery) | Resend + a domain | ~$10-12/yr |
| AI | Anthropic API, prepaid credit + spend limit | usage |
| Payments | Stripe (owner must be 18+: guardian or LLC) | % per charge |
| Google sign-in / Drive | Google Cloud OAuth client + API key | $0, optional |

List every env var by name with where it comes from. Never ask for or print a
secret in chat; they go in the host's settings. Personal details (owner email,
legal name) go in env vars, not in source: git history is forever, and public
repos get scraped. Remind them their legal name/contact email will appear on
the Terms and Privacy pages.

### Launch traps (each one cost time on Labhinge)

- **Pick the name first.** Labhinge was renamed three times, each touching code,
  domains and email. Check the domain, trademarks and existing products first.
- **Deploy a bare page early**, so hosting, database and env vars are proven
  before there are features to debug on top.
- **Auto-deploy only when every check passes**, and expose `/api/version` so you
  can prove which commit is live. It can show the old build for a few seconds.
- **Without a verified domain, Resend's test sender only reaches the account
  owner**, so nobody else can reset a password. Buy the domain before inviting
  anyone.
- **Live signup tests:** made-up domains fail a real-email check; use
  `delivered+tag@resend.dev`.
- **Uploaded files are hostile.** Never run a lazy or unanchored regex over a
  whole document: files of unclosed tags hung the server.
- **Sign up as a stranger, on a phone, before sending the link to anyone.**

### Then stop building

Put it in front of five real users and watch them do the one job. Fix what
blocks them. If nobody comes back a second time, the problem is the idea or
who you are asking, not a missing feature. For work across sessions, keep a
short state file: done, next step, open questions.

## 5. Final report format

What changed (one line each) → what you verified and how → harsh truths (what
isn't done, what you couldn't reproduce, what will break at scale) → the next
decision that is theirs. No marketing tone.

## Non-negotiables

- IDs from URLs/forms are untrusted: look up inside the workspace scope, 404
  otherwise. Private records use one scope helper everywhere.
- Rate-limit login, reset, invites, AI, uploads, exports; in Postgres on Vercel.
- Webhooks: verify signature on the raw body, dedupe by event id, re-fetch the
  object; never trust a redirect's query string for plan state.
- Login/reset never reveal whether an email exists.
- CSV export neutralises `= + - @`.
- Unconfigured feature = honest "not switched on" message. Never simulate success.
- Terms, privacy, data export, account deletion before real users.
