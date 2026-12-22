import Stripe from 'stripe';
import { PLANS, type PlanId } from '@/lib/plans';
import { publicBaseUrl } from './mailer';

/**
 * Stripe Billing: Checkout to subscribe, the Customer Portal to change card,
 * see invoices or switch plan, webhooks to hear about every change.
 *
 * Card details are typed into Stripe's own pages and never reach this server.
 * Stripe charges each period, retries a failed payment and emails receipts;
 * Labhinge only reads what Stripe says and acts on it.
 *
 * Test mode unless the secret key starts sk_live_, which is how Stripe itself
 * tells them apart, so a half-configured deployment cannot take real money.
 *
 * SETUP REQUIRED before this can take a payment (BILLING.md has the steps):
 *   1. A Stripe account, owned by an adult (a parent or guardian, or a
 *      company): STRIPE_SECRET_KEY.
 *   2. `npm run stripe:setup` creates the product and the six prices at the
 *      Pricing page's amounts, and the webhook, and prints the STRIPE_PRICE_*
 *      and STRIPE_WEBHOOK_SECRET values.
 *   3. In the Stripe dashboard, turn on the Customer Portal (Settings →
 *      Billing → Customer portal), allowing cancelling and switching plans.
 */

export class BillingNotConfiguredError extends Error {
  constructor(detail = 'Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and the price ids.') {
    super(`Payments are not configured on this deployment. ${detail}`);
    this.name = 'BillingNotConfiguredError';
  }
}

export class StripeBillingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StripeBillingError';
  }
}

export type PaidPlanId = Exclude<PlanId, 'free'>;
export type Interval = 'month' | 'year';
export const PAID_PLANS: PaidPlanId[] = ['lab', 'group', 'department'];

/** The variable holding Stripe's price id for each plan and billing period. */
export function priceEnvName(plan: PaidPlanId, interval: Interval): string {
  return `STRIPE_PRICE_${plan.toUpperCase()}_${interval === 'month' ? 'MONTHLY' : 'YEARLY'}`;
}

/** Real money moves only with a live key. */
export function stripeLive(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? '').startsWith('sk_live_');
}

let client: Stripe | null = null;

/**
 * The Stripe client. STRIPE_API_BASE points it at a stand-in for tests, and
 * is refused with a live key, so it can never redirect real payments.
 */
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new BillingNotConfiguredError();
  const base = process.env.STRIPE_API_BASE;
  if (base && stripeLive()) throw new BillingNotConfiguredError('STRIPE_API_BASE is for tests only and cannot be used with a live key.');
  if (client) return client;
  const url = base ? new URL(base) : null;
  client = new Stripe(key, {
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: 'Labhinge' },
    ...(url ? { host: url.hostname, port: Number(url.port || 80), protocol: url.protocol.replace(':', '') as 'http' | 'https' } : {}),
  });
  return client;
}

/**
 * What is stopping this deployment taking a payment, in words, or null.
 * Names the actual gap, so a deployment says what to fix.
 */
export function billingProblem(): string | null {
  if (!process.env.STRIPE_SECRET_KEY) return 'STRIPE_SECRET_KEY is not set, so this deployment cannot reach Stripe.';
  const missing = PAID_PLANS.flatMap((plan) => (['month', 'year'] as const).map((i) => priceEnvName(plan, i))).filter(
    (name) => !process.env[name],
  );
  if (missing.length > 0) {
    return `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set, so those plans have nothing to subscribe to. Run npm run stripe:setup.`;
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return 'STRIPE_WEBHOOK_SECRET is not set, so Stripe could not tell Labhinge about renewals, failed payments or cancellations.';
  }
  if (process.env.NODE_ENV === 'production' && !publicBaseUrl()) {
    return 'The site has no public address (NEXT_PUBLIC_APP_URL), so Stripe would send customers back to localhost.';
  }
  return null;
}

export function priceIdFor(plan: PaidPlanId, interval: Interval): string {
  const id = process.env[priceEnvName(plan, interval)];
  if (!id) throw new BillingNotConfiguredError(`${priceEnvName(plan, interval)} is not set.`);
  return id;
}

/** Maps a Stripe price id back to the plan and period it is. Unknown prices map to nothing, never to a plan. */
export function planForPrice(priceId: string | null | undefined): { plan: PaidPlanId; interval: Interval } | null {
  if (!priceId) return null;
  for (const plan of PAID_PLANS) {
    for (const interval of ['month', 'year'] as const) {
      if (process.env[priceEnvName(plan, interval)] === priceId) return { plan, interval };
    }
  }
  return null;
}

/** The price this deployment promises for a plan and period, in US dollars. */
export function priceFor(plan: PaidPlanId, interval: Interval): number {
  return interval === 'month' ? PLANS[plan].monthly : PLANS[plan].yearly;
}

/**
 * Stripe's subscription statuses, narrowed to the ones Labhinge acts on. A
 * subscription set to cancel at the period end is "canceled" here: nothing
 * more will be charged, and the plan runs until that date.
 */
export function mapStripeStatus(sub: Pick<Stripe.Subscription, 'status' | 'cancel_at_period_end'>): 'active' | 'past_due' | 'canceled' | 'none' {
  switch (sub.status) {
    case 'active':
    case 'trialing':
      return sub.cancel_at_period_end ? 'canceled' : 'active';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
    case 'incomplete_expired':
      return 'canceled';
    default:
      // incomplete, paused: no payment has gone through.
      return 'none';
  }
}

/** When the paid period ends. Newer Stripe API versions keep it on the subscription item. */
export function periodEndOf(sub: Stripe.Subscription): Date | null {
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const seconds = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  return seconds ? new Date(seconds * 1000) : null;
}

export function priceIdOf(sub: Stripe.Subscription): string | null {
  return sub.items?.data?.[0]?.price?.id ?? null;
}

/** Starts Checkout for a new subscription. The lab id rides on the subscription itself, where only this server can put it. */
export async function createCheckout(input: {
  plan: PaidPlanId;
  interval: Interval;
  workspaceId: string;
  email: string;
  customerId: string | null;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: priceIdFor(input.plan, input.interval), quantity: 1 }],
    client_reference_id: input.workspaceId,
    subscription_data: { metadata: { workspaceId: input.workspaceId } },
    ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
  });
  if (!session.url) throw new StripeBillingError('Stripe did not return a checkout page. Nothing was charged.');
  return session.url;
}

/** The Customer Portal: card, invoices, and (when given) straight to confirming a plan change. */
export async function portalUrl(input: {
  customerId: string;
  returnUrl: string;
  change?: { subscriptionId: string; plan: PaidPlanId; interval: Interval };
}): Promise<string> {
  let flow: Stripe.BillingPortal.SessionCreateParams.FlowData | undefined;
  if (input.change) {
    const sub = await stripe().subscriptions.retrieve(input.change.subscriptionId);
    const item = sub.items.data[0];
    if (!item) throw new StripeBillingError('That subscription has nothing to change.');
    flow = {
      type: 'subscription_update_confirm',
      subscription_update_confirm: {
        subscription: input.change.subscriptionId,
        items: [{ id: item.id, price: priceIdFor(input.change.plan, input.change.interval), quantity: 1 }],
      },
      after_completion: { type: 'redirect', redirect: { return_url: input.returnUrl } },
    };
  }
  const session = await stripe().billingPortal.sessions.create({
    customer: input.customerId,
    return_url: input.returnUrl,
    ...(flow ? { flow_data: flow } : {}),
  });
  return session.url;
}

export async function getStripeSubscription(id: string): Promise<Stripe.Subscription> {
  if (!/^sub_[A-Za-z0-9]{6,64}$/.test(id)) throw new StripeBillingError('That is not a Stripe subscription id.');
  return stripe().subscriptions.retrieve(id);
}

/** The Checkout session Stripe sent the customer back with, and the subscription it made. */
export async function getCheckoutSession(id: string): Promise<Stripe.Checkout.Session> {
  if (!/^cs_[A-Za-z0-9_]{6,120}$/.test(id)) throw new StripeBillingError('That is not a Stripe checkout session.');
  return stripe().checkout.sessions.retrieve(id);
}

/** Stops renewal; the plan runs to the end of the period already paid for. */
export async function cancelAtPeriodEnd(subscriptionId: string): Promise<Stripe.Subscription> {
  return stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: true });
}

/** Undoes a cancellation made earlier in the same paid period: the plan simply carries on renewing. */
export async function resumeSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
  return stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: false });
}

/** Checks a webhook's signature against STRIPE_WEBHOOK_SECRET and returns the event, or throws. */
export function verifyWebhook(raw: string, signature: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new BillingNotConfiguredError('STRIPE_WEBHOOK_SECRET is not set.');
  if (!signature) throw new StripeBillingError('No signature.');
  return stripe().webhooks.constructEvent(raw, signature, secret);
}
