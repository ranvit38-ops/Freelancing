import { afterEach, describe, expect, it } from 'vitest';
import type Stripe from 'stripe';
import { billingProblem, mapStripeStatus, periodEndOf, planForPrice, priceIdOf, stripe, stripeLive } from './stripe';

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

const sub = (over: Partial<Stripe.Subscription> & { periodEnd?: number; price?: string } = {}) =>
  ({
    status: 'active',
    cancel_at_period_end: false,
    items: { data: [{ price: { id: over.price ?? 'price_LABM' }, current_period_end: over.periodEnd ?? 1_900_000_000 }] },
    ...over,
  }) as unknown as Stripe.Subscription;

describe('mapStripeStatus', () => {
  it('reads paid, failing, ended and set-to-end subscriptions as the plan rules expect', () => {
    expect(mapStripeStatus(sub())).toBe('active');
    expect(mapStripeStatus(sub({ cancel_at_period_end: true }))).toBe('canceled');
    expect(mapStripeStatus(sub({ status: 'past_due' }))).toBe('past_due');
    expect(mapStripeStatus(sub({ status: 'unpaid' }))).toBe('past_due');
    expect(mapStripeStatus(sub({ status: 'canceled' }))).toBe('canceled');
    expect(mapStripeStatus(sub({ status: 'incomplete' }))).toBe('none');
  });
});

describe('prices and periods', () => {
  it('maps only this deployment’s six prices to plans; anything else is no plan', () => {
    process.env.STRIPE_PRICE_LAB_MONTHLY = 'price_LABM';
    process.env.STRIPE_PRICE_GROUP_YEARLY = 'price_GRPY';
    expect(planForPrice('price_LABM')).toEqual({ plan: 'lab', interval: 'month' });
    expect(planForPrice('price_GRPY')).toEqual({ plan: 'group', interval: 'year' });
    expect(planForPrice('price_someone_elses')).toBeNull();
    expect(planForPrice(undefined)).toBeNull();
  });

  it('reads the period end and price from the subscription item', () => {
    expect(periodEndOf(sub({ periodEnd: 1_900_000_000 }))?.toISOString()).toBe(new Date(1_900_000_000_000).toISOString());
    expect(priceIdOf(sub({ price: 'price_X' }))).toBe('price_X');
  });
});

describe('configuration', () => {
  it('names what is missing, and is satisfied once everything is set', () => {
    for (const k of Object.keys(process.env)) if (k.startsWith('STRIPE_')) delete process.env[k];
    expect(billingProblem()).toMatch(/STRIPE_SECRET_KEY/);
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    expect(billingProblem()).toMatch(/STRIPE_PRICE_LAB_MONTHLY/);
    for (const name of ['LAB', 'GROUP', 'DEPARTMENT']) for (const p of ['MONTHLY', 'YEARLY']) process.env[`STRIPE_PRICE_${name}_${p}`] = `price_${name}${p}`;
    expect(billingProblem()).toMatch(/STRIPE_WEBHOOK_SECRET/);
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_x';
    expect(billingProblem()).toBeNull();
  });

  it('only a live key moves real money, and a live key refuses the test stand-in', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    expect(stripeLive()).toBe(false);
    process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    process.env.STRIPE_API_BASE = 'http://127.0.0.1:4558';
    expect(stripeLive()).toBe(true);
    expect(() => stripe()).toThrow(/tests only/);
  });
});
