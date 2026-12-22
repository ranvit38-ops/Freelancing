/**
 * Paying, end to end, through the real interface and a stand-in Stripe.
 *
 * Needs a server that is NOT in pilot mode (a pilot never bills), with the
 * fakes running and Stripe pointed at them:
 *
 *   STRIPE_SECRET_KEY=sk_test_fake STRIPE_API_BASE=http://127.0.0.1:4558 STRIPE_WEBHOOK_SECRET=whsec_e2e_0123456789 \
 *   STRIPE_PRICE_LAB_MONTHLY=price_LABM STRIPE_PRICE_LAB_YEARLY=price_LABY \
 *   STRIPE_PRICE_GROUP_MONTHLY=price_GRPM STRIPE_PRICE_GROUP_YEARLY=price_GRPY \
 *   STRIPE_PRICE_DEPARTMENT_MONTHLY=price_DEPM STRIPE_PRICE_DEPARTMENT_YEARLY=price_DEPY  (plus the e2e basics)
 *   npm run e2e:billing
 *
 * Subscribe, get the terms by email, change plan through the portal, take a
 * signed webhook and refuse forged ones, stop the plan when a month goes
 * unpaid, cancel inside Labhinge and keep the plan to the end of the paid
 * period, resume without a second charge, then subscribe again.
 */
import { createHmac } from 'node:crypto';
import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3001';
const MAIL = process.env.E2E_FAKE_MAIL ?? 'http://127.0.0.1:4556';
const STRIPE = process.env.E2E_FAKE_STRIPE ?? 'http://127.0.0.1:4558';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_e2e_0123456789';
const email = `payer-${Date.now()}@labhinge.test`;
const results = [];
let errors = [];

const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
// The app and the stand-ins only; "Stripe" here is the fake on :4558.
await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('response', (r) => r.status() >= 500 && errors.push(`HTTP ${r.status()} ${r.url()}`));

async function step(name, fn) {
  errors = [];
  try {
    await fn();
    if (errors.length) throw new Error(errors.join('\n      '));
    results.push(true);
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n').slice(0, 8).join('\n      ')}`);
  }
}
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const expectText = (text, timeout = 15_000) =>
  page.getByText(text, { exact: false }).and(page.locator(':visible')).first().waitFor({ timeout });
const mailTo = async () => (await (await fetch(`${MAIL}/__log`)).json()).filter((m) => JSON.stringify(m.body.to).includes(email));
/** The newest subscription the fake Stripe made. */
const subscriptionId = async () => {
  const log = await (await fetch(`${STRIPE}/__log`)).json();
  return [...JSON.stringify(log).matchAll(/subscriptions\/(sub_FAKE[a-z0-9]+)/g)].map((m) => m[1]).at(-1);
};
/** Signed the way Stripe signs: t=<time>,v1=HMAC-SHA256(secret, "<time>.<body>"). */
const webhook = (event, signature = 'good') => {
  const payload = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', signature === 'good' ? WEBHOOK_SECRET : 'whsec_not_the_secret').update(`${t}.${payload}`).digest('hex');
  return fetch(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(signature ? { 'stripe-signature': `t=${t},v1=${v1}` } : {}) },
    body: payload,
  });
};
const subEvent = (id, n) => ({ id: `evt_e2e_${Date.now()}_${n}`, object: 'event', type: 'customer.subscription.updated', data: { object: { object: 'subscription', id } } });
const setSub = (id, body) => fetch(`${STRIPE}/__set/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

console.log(`\nLabhinge billing against ${BASE}\n`);

await step('a new lab signs up and sees the renewal terms beside the subscribe buttons', async () => {
  await page.goto(`${BASE}/signup`);
  await page.fill('#name', 'Pat Payer');
  await page.fill('#email', email);
  await page.fill('#password', 'a-very-long-password');
  if (await page.locator('#workspaceName').count()) await page.fill('#workspaceName', 'Paying Lab');
  await page.check('#agreeTerms');
  await page.click('button[type=submit]:not([data-join-paste])');
  await page.waitForURL(/dashboard|start/);
  await page.goto(`${BASE}/billing`);
  const terms = await page.locator('[data-renewal-terms]').innerText();
  assert(/renew automatically/.test(terms) && /Cancel plan/.test(terms), terms);
  assert(await page.locator('[data-renewal-terms] a[href="/terms"]').count(), 'no link to the Terms');
  await expectText('Lab, $49 a month');
  await expectText('Lab, $490 a year');
});

await step('the site-wide daily AI ceiling holds: a request past it is refused, nothing is spent', async () => {
  // This server runs with LABHINGE_AI_DAILY_LIMIT=0.
  const r = await page.evaluate(async () => {
    const res = await fetch('/api/labbot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'What is in this lab?' }) });
    return { status: res.status, body: await res.text() };
  });
  assert(r.status === 429 && /AI is busy for today/.test(r.body), `status ${r.status}: ${r.body.slice(0, 120)}`);
});

await step('leaving Stripe without subscribing says nothing was charged', async () => {
  await page.goto(`${BASE}/billing?checkout=cancelled`);
  await expectText('Nothing was charged');
});

await step('tampering: a typed success address, an edited plan, someone else\'s subscription, a garbage id', async () => {
  // Typing ?checkout=success claims nothing: the lab is still on Free.
  await page.goto(`${BASE}/billing?checkout=success`);
  assert(!(await page.locator('body').innerText()).includes('Subscribed'), 'a typed address claimed a subscription');
  // Editing the plan in the page before pressing the button is refused.
  await page.goto(`${BASE}/billing`);
  const button = page.getByRole('button', { name: 'Lab, $49 a month' });
  await button.evaluate((b) => {
    const plan = b.form.querySelector('input[name=plan]');
    plan.value = 'free';
  });
  await button.click();
  await expectText('Choose one of the paid plans');
  assert(new URL(page.url()).host === new URL(BASE).host, 'an edited plan still went to Stripe');
  // A real, paid checkout that was for a different lab.
  const form = new URLSearchParams({ mode: 'subscription', 'line_items[0][price]': 'price_DEPM', 'line_items[0][quantity]': '1', client_reference_id: '00000000-0000-4000-8000-000000000000', 'subscription_data[metadata][workspaceId]': '00000000-0000-4000-8000-000000000000', success_url: `${BASE}/api/stripe/return?session_id={CHECKOUT_SESSION_ID}` });
  const other = await (await fetch(`${STRIPE}/v1/checkout/sessions`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form })).json();
  await fetch(`${STRIPE}/checkout/${other.id}`, { redirect: 'manual' });
  for (const id of [other.id, '../../v1/customers', "cs_1' OR '1'='1", 'cs_' + 'A'.repeat(500)]) {
    await page.goto(`${BASE}/api/stripe/return?session_id=${encodeURIComponent(id)}`);
    await page.waitForURL(/\/billing/, { timeout: 20_000 });
    const text = await page.locator('body').innerText();
    assert(!(await page.getByRole('button', { name: /Your current plan/ }).count()), `${id} gave this lab a paid plan`);
    assert(!text.includes('Subscribed'), `${id} was accepted as this lab's subscription`);
  }
});

await step('subscribing goes through Stripe Checkout and comes back on the plan', async () => {
  await page.goto(`${BASE}/billing`);
  await page.getByRole('button', { name: 'Lab, $49 a month' }).click();
  await page.waitForURL(/checkout=success/, { timeout: 20_000 });
  await expectText('Subscribed');
  await expectText('$49 a month, through Stripe');
  assert(await page.getByRole('button', { name: 'Your current plan, $49 a month' }).isDisabled(), 'can subscribe to the plan already held');
  assert(await page.getByRole('button', { name: /Manage billing/ }).count(), 'no way to the card and invoices');
});

await step('the owner gets the renewal terms and how to cancel by email, once', async () => {
  const mails = await mailTo();
  const started = mails.filter((m) => /Lab plan/.test(m.body.subject));
  assert(started.length === 1, `${started.length} confirmation emails`);
  const text = started[0].body.text;
  assert(/renews automatically/.test(text) && /Cancel plan/.test(text) && /\$49 a month/.test(text), text);
  await page.getByRole('button', { name: /Refresh from Stripe/ }).click();
  await expectText('Stripe says');
  assert((await mailTo()).filter((m) => /Lab plan/.test(m.body.subject)).length === 1, 'refreshing sent the confirmation again');
});

await step('webhooks: forged and unsigned are refused, a signed one is handled once', async () => {
  const id = await subscriptionId();
  const event = { id: `evt_e2e_${Date.now()}`, object: 'event', type: 'invoice.paid', data: { object: { object: 'invoice', subscription: id } } };
  assert((await webhook(event, '')).status === 400, 'unsigned accepted');
  assert((await webhook(event, 'forged')).status === 400, 'forged accepted');
  const first = await webhook(event);
  assert(first.status === 200 && (await first.json()).received, 'signed refused');
  const again = await (await webhook(event)).json();
  assert(again.duplicate === true, 'a replay was handled twice');
});

await step('changing plan goes through the Stripe portal and confirms the new price', async () => {
  await page.goto(`${BASE}/billing`);
  await page.getByRole('button', { name: 'Group, $990 a year' }).click();
  await page.waitForURL(/checkout=success/, { timeout: 20_000 });
  await expectText('$990 a year, through Stripe');
  assert((await mailTo()).some((m) => /Group plan/.test(m.body.subject) && /\$990 a year/.test(m.body.text)), 'no confirmation of the new price');
});

await step('a month that is never paid for stops the plan; paying turns it back on', async () => {
  const id = await subscriptionId();
  const nudge = (n) => webhook(subEvent(id, n));
  // The renewal was due 10 days ago and Stripe's retries have not succeeded.
  await setSub(id, { status: 'past_due', periodEndInDays: -10 });
  assert((await nudge(1)).status === 200, 'webhook refused');
  await page.goto(`${BASE}/billing`);
  await expectText('read-only because its last payment never arrived');
  // Paid: the period moves on and the plan is back.
  await setSub(id, { status: 'active', periodEndInDays: 365 });
  assert((await nudge(2)).status === 200, 'webhook refused');
  await page.reload();
  assert(!(await page.locator('body').innerText()).includes('read-only because'), 'still read-only after paying');
});

await step('cancelling inside Labhinge stops payment but keeps the plan until the paid period ends', async () => {
  await page.goto(`${BASE}/billing`);
  // The box must be ticked: the browser will not send the form without it.
  assert(await page.locator('input[name=confirm][required]').count(), 'cancel needs no confirmation');
  await page.locator('input[name=confirm]').check();
  await page.getByRole('button', { name: 'Cancel plan' }).click();
  // The page redraws as cancelled: the form goes, and the notice says until
  // when. Not "stays active until" alone: the tick box's own label says that.
  await expectText('The plan is cancelled');
  await page.reload();
  await expectText('The plan is cancelled');
  assert(!(await page.getByRole('button', { name: 'Cancel plan' }).count()), 'still offers to cancel a cancelled plan');
  assert(!(await page.locator('body').innerText()).includes('read-only because'), 'cancelled lab went read-only at once');
  const cancelled = (await mailTo()).filter((m) => /is cancelled/.test(m.body.subject));
  assert(cancelled.length === 1 && /nothing more will be charged/.test(cancelled[0].body.text), 'no cancellation email');
});

await step('choosing the same plan again while it is still paid resumes it, with no second subscription', async () => {
  const before = await subscriptionId();
  await page.getByRole('button', { name: /Group, \$990 a year/ }).click();
  await page.waitForURL(/checkout=resumed/, { timeout: 20_000 });
  await expectText('the cancellation is undone');
  assert((await subscriptionId()) === before, 'a second subscription was started for weeks already paid for');
  assert(!(await page.locator('body').innerText()).includes('The plan is cancelled'), 'still shown as cancelled');
});

await step('after the paid period ends, subscribing again starts a new subscription', async () => {
  const old = await subscriptionId();
  await page.locator('input[name=confirm]').check();
  await page.getByRole('button', { name: 'Cancel plan' }).click();
  await expectText('The plan is cancelled');
  // The period runs out, and Stripe ends the subscription.
  await setSub(old, { status: 'canceled', periodEndInDays: -1 });
  assert((await webhook(subEvent(old, 9))).status === 200, 'webhook refused');
  await page.goto(`${BASE}/billing`);
  await page.getByRole('button', { name: 'Lab, $49 a month' }).click();
  await page.waitForURL(/checkout=success/, { timeout: 20_000 });
  await expectText('$49 a month, through Stripe');
  assert((await subscriptionId()) !== old, 'no new subscription');
});

await browser.close();
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
