/**
 * Sets up Stripe for Labquill in one go, and prints the values to paste into
 * your host's environment settings.
 *
 *   STRIPE_SECRET_KEY=sk_test_… npm run stripe:setup -- --webhook https://your-site/api/stripe/webhook
 *
 * Creates (or reuses, if run again) the Labquill product, the six prices at
 * the Pricing page's amounts, the Customer Portal settings (card, invoices,
 * switching plan, cancelling at the period end), and the webhook. Run it once
 * with the test key, and again with the live key when you are ready.
 */
import Stripe from 'stripe';
import { PLANS } from '../src/lib/plans';

const PAID = ['lab', 'group', 'department'] as const;
const EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
];

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Set STRIPE_SECRET_KEY first (sk_test_… to try it, sk_live_… for real payments).');
  const webhookArg = process.argv.indexOf('--webhook');
  const webhookUrl = webhookArg > 0 ? process.argv[webhookArg + 1] : undefined;
  const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  const stripe = new Stripe(key, base ? { host: base.hostname, port: Number(base.port || 80), protocol: base.protocol.replace(':', '') as 'http' | 'https' } : {});
  console.log(key.startsWith('sk_live_') ? 'LIVE mode: real money.' : 'Test mode: no real money moves.');

  const existing = (await stripe.products.search({ query: "metadata['app']:'labquill'" })).data[0];
  const product = existing ?? (await stripe.products.create({ name: 'Labquill', metadata: { app: 'labquill' } }));

  const lines: string[] = [];
  const priceIds: string[] = [];
  for (const plan of PAID) {
    for (const interval of ['month', 'year'] as const) {
      const amount = (interval === 'month' ? PLANS[plan].monthly : PLANS[plan].yearly) * 100;
      const lookup = `labquill_${plan}_${interval}ly_${amount}`;
      const found = (await stripe.prices.list({ lookup_keys: [lookup], limit: 1 })).data[0];
      const price =
        found ??
        (await stripe.prices.create({
          product: product.id,
          currency: 'usd',
          unit_amount: amount,
          recurring: { interval },
          lookup_key: lookup,
          nickname: `${PLANS[plan].name}, ${interval === 'month' ? 'monthly' : 'yearly'}`,
        }));
      priceIds.push(price.id);
      lines.push(`STRIPE_PRICE_${plan.toUpperCase()}_${interval === 'month' ? 'MONTHLY' : 'YEARLY'}=${price.id}`);
    }
  }

  // What people may do in the Customer Portal: their card, their invoices,
  // switching between the six prices, and cancelling at the period end.
  await stripe.billingPortal.configurations.create({
    business_profile: { headline: 'Labquill billing' },
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        proration_behavior: 'create_prorations',
        products: [{ product: product.id, prices: priceIds }],
      },
    },
  });

  if (webhookUrl) {
    const endpoint = await stripe.webhookEndpoints.create({ url: webhookUrl, enabled_events: EVENTS, description: 'Labquill' });
    lines.push(`STRIPE_WEBHOOK_SECRET=${endpoint.secret}`);
  } else {
    lines.push('# STRIPE_WEBHOOK_SECRET: run again with --webhook https://<your site>/api/stripe/webhook to create it');
  }

  console.log('\nPaste these into your host (Vercel: Project, Settings, Environment Variables):\n');
  console.log(lines.join('\n'));
  console.log('\nThen redeploy. Keep LABQUILL_PILOT_MODE=1 until you have tested a subscription with card 4242 4242 4242 4242.');
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
