# Keeping Labquill good: what to run, and when

Prompts to paste into Claude Code (from the repository root), grouped by when to
run them. Each says what a good result looks like. Most of the checking is
already automated; these are for what tests cannot judge on their own.

The automated checks run on every push (`.github/workflows/labquill.yml`):
typecheck, lint, unit and integration tests, the full end-to-end run (with an
accessibility check of every page in light and dark), billing, and the Docker
image. Run them locally with:

```bash
cd apps/labquill
npm run typecheck && npm run lint && npm test && npm run build
npm run e2e:fakes &   # stand-ins for Claude, email, Google and Stripe
npm run e2e && npm run e2e:billing
```

## Before every release

**Security: try to break in by changing the address.**
> In apps/labquill, act as an attacker with a normal account in one lab. For every
> route under src/app, try: another lab's ids, ids of a private experiment I am
> not on, a logged-out request, a different HTTP method, script and SQL in every
> query parameter, `..` in file paths, and `next`/`then`/`returnTo` pointing off
> the site. Add anything that gets through as a failing step in e2e/pipelines.mjs
> ("URL tampering"), then fix it.

Good result: the URL tampering, isolation and private-experiment steps pass,
and any new route has been added to them.

**Billing: still impossible to get a plan without paying.**
> Read src/server/stripe.ts, billing-sync.ts, actions/billing.ts and the Stripe
> routes. Check that a plan only ever comes from Stripe's own copy of a
> subscription whose custom_id is this lab, that webhooks are verified and
> de-duplicated, that an unpaid month stops the plan after PAYMENT_GRACE_DAYS,
> and that nothing in a URL or form can choose the price. Extend e2e/billing.mjs
> for anything new.

**What's new.** Add an entry to `src/lib/changelog.ts` for anything a lab would
notice. It shows on /changelog and moves the sitemap's date.

## After adding a feature

**Does it respect private experiments?**
> I added <feature>. Find every query it makes in src/server/queries.ts. Each one
> that reads experiments, or anything that points at one (notes, files, datasets,
> messages, links), must go through experimentScope, experimentIdVisible,
> fileVisibleTo or hrefVisible. Add a case to the "private experiments" suite in
> queries.integration.test.ts.

**Is it simple to use?**
> Review <page> for a researcher who has never seen Labquill: what is unclear,
> what has no empty state, what asks them to type something we could fill in,
> and what text could be cut. List problems by impact, then fix the top three.

## Every few months

**Speed.**
> Build apps/labquill and measure the JavaScript, CSS and HTML each public page
> and the dashboard send, and their largest contentful paint. Find anything
> server-only (jszip, papaparse, the Anthropic SDK) that reached the browser, and
> anything loaded on every page that only one page needs. Fix the top five.

Last checked 1 December 2026: the home page sends about 145 KB of script
(gzipped), mostly React and Next.js themselves; nothing server-only reaches the
browser; largest paint about 0.2 s locally.

**Dependencies.**
> Run npm audit in apps/labquill and list what is fixable without a major
> upgrade. Upgrade, run every check above, and say what changed.

**Sitemap.** `src/app/sitemap.ts` and `robots.ts` list the public pages only.
When a public page is added, add it to both, and to the public-page lists in
e2e/pipelines.mjs.

## Deliberately not done

**Google Analytics.** Labquill holds unpublished research. A third-party
tracker on those pages would contradict the privacy statement, and many
universities would need a review before allowing it. The Owner page already
counts signups, active labs and paying labs from Labquill's own database. If
more is ever needed, count events server-side in that database, never with a
tracking script in the browser.
