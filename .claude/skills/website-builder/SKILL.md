---
name: website-builder
description: Build a real web app or SaaS site (also "app builder") on Next.js + Postgres, deployed to Vercel with Stripe payments, the way Labquill (apps/labquill) is built. Use when starting a new site or app, adding accounts, payments, file uploads, AI features or deploying, or when asked to "build an app/website like this".
---

# Website / app builder

Stack: Next.js App Router + TypeScript + Tailwind, Postgres (Neon on Vercel) with
Drizzle, zod, Stripe, Vercel. Worked example for every rule: `apps/labquill/`.

## Order of work

1. **One sentence of who pays and why.** If you can't write it, don't build yet.
2. **Schema first** (`src/db/schema.ts` + numbered SQL migrations run at build by
   `vercel-build`). Every tenant row has a `workspace_id`.
3. **One query file** (`src/server/queries.ts`). Every read/write of tenant data
   goes through it, scoped by `session.workspaceId`. No ad-hoc DB calls in pages.
4. **Server actions validate with zod**, check role, rate-limit, then call queries.
5. **UI** with Tailwind tokens (CSS variables), semantic HTML, labelled controls.
6. **Payments last**, once someone has used the free version.

## Non-negotiables (security)

- IDs from the URL or form are untrusted: look them up *inside* the workspace
  scope and 404 if not found (`authz.ts`, `NotFoundInWorkspaceError`).
- Private records: one scope helper used everywhere (`experimentScope` pattern),
  not per-page checks.
- Rate-limit logins, resets, invites, AI, exports. On Vercel limits must live in
  Postgres (`src/server/limits.ts`): memory resets per function instance.
- CSV out: neutralise `= + - @` (`src/lib/csv.ts`).
- Webhooks: verify the signature on the raw body, dedupe by event id, then
  re-fetch the object from the provider; never trust the event body for plan.
- Never trust a return URL's query (`session_id`): fetch it and check it belongs
  to this workspace (`client_reference_id`, metadata).
- Password reset / signup must not reveal whether an email exists.
- Secrets only in env (`src/lib/env.ts` validates); never in client components.
- Honest states: unconfigured feature says so; never fake success.

## Stripe (subscriptions)

- `npm run stripe:setup` pattern (`scripts/stripe-setup.ts`): product, prices
  with lookup keys, Customer Portal config, webhook endpoint.
- New subscriber → Checkout (`mode: subscription`, `client_reference_id`,
  `subscription_data.metadata.workspaceId`). Existing → Customer Portal.
- Webhook events: `checkout.session.completed`, `customer.subscription.*`,
  `invoice.paid`, `invoice.payment_failed`. See `src/app/api/stripe/webhook/`.
- Map status in one pure function (`mapStripeStatus`) and unit-test it.
- Cancel = `cancel_at_period_end`; re-choosing the same plan resumes, never
  double-bills.
- Owner of the Stripe account must be 18+ (a guardian or an LLC for minors).

## Vercel (free Hobby = non-commercial only; charging money needs Pro)

- Request bodies max 4.5 MB → cap uploads at ~4 MB; stream large responses
  (`streamBody` in `src/lib/rate-limit.ts`), buffered ones over 4.5 MB fail.
- No persistent disk → files in Postgres or Blob; small DB pool (`max: 3`).
- Cron = GET with `Authorization: Bearer $CRON_SECRET` (`vercel.json`); Hobby
  runs daily at most.
- No long-lived timers: anything periodic goes through cron.
- Site URL falls back to `VERCEL_PROJECT_PRODUCTION_URL`.

## Testing

- Pure logic in `src/lib/*.ts` with Vitest next to it.
- Integration tests against a real local Postgres (`*.integration.test.ts`).
- Playwright e2e against the built app with fake Stripe/email/AI servers
  (`e2e/fakes.mjs`): the payment flow is tested end to end with no real money.
- Before shipping: typecheck, lint, unit, e2e, and a phone-width check.

## Before launch checklist

- Five real users used it without you explaining it.
- Stripe in test mode end to end (card 4242 4242 4242 4242), then live.
- Terms + privacy pages, data export, account deletion.
- Backups on (Neon has point-in-time restore on paid plans only).
