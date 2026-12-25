import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { apiError } from '@/lib/api-error';
import { claimBillingEvent } from '@/server/queries';
import { getStripeSubscription, verifyWebhook } from '@/server/stripe';
import { storeSubscription } from '@/server/billing-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Stripe webhook: new subscriptions, renewals, failed payments, plan changes
 * and cancellations.
 *
 * The signature is checked with STRIPE_WEBHOOK_SECRET before anything is
 * trusted; without that anyone could POST themselves a paid plan. Even then
 * the event is only a nudge: the subscription is read fresh from Stripe, so a
 * stale or replayed body changes nothing. Each event id is handled once.
 */
const SUBSCRIPTION_EVENTS = new Set([
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
]);

function subscriptionIdOf(event: Stripe.Event): string | null {
  const object = event.data.object as { object?: string; id?: string; subscription?: unknown; parent?: { subscription_details?: { subscription?: unknown } } };
  if (object.object === 'subscription') return object.id ?? null;
  const ref = object.subscription ?? object.parent?.subscription_details?.subscription;
  if (typeof ref === 'string') return ref;
  if (ref && typeof ref === 'object' && 'id' in ref) return String((ref as { id: string }).id);
  return null;
}

export async function POST(request: Request) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return apiError(503, 'Webhook not configured', { hint: 'Whoever runs the site sets STRIPE_WEBHOOK_SECRET to this endpoint’s signing secret from Stripe.' });
  }
  const raw = await request.text();
  let event: Stripe.Event;
  try {
    event = verifyWebhook(raw, request.headers.get('stripe-signature'));
  } catch {
    // Never log the body: it is unverified and attacker-controlled.
    return apiError(400, 'Invalid signature', { hint: 'Only Stripe can call this. If Stripe did, check that STRIPE_WEBHOOK_SECRET matches this endpoint’s signing secret.' });
  }
  if (!SUBSCRIPTION_EVENTS.has(event.type)) return NextResponse.json({ received: true, ignored: true });
  const subscriptionId = subscriptionIdOf(event);
  if (!subscriptionId) return NextResponse.json({ received: true, ignored: true });
  if (!(await claimBillingEvent(event.id))) return NextResponse.json({ received: true, duplicate: true });

  try {
    const sub = await getStripeSubscription(subscriptionId);
    const workspaceId = sub.metadata?.workspaceId;
    if (workspaceId) await storeSubscription(workspaceId, sub);
  } catch (error) {
    // A 500 makes Stripe retry later.
    console.error(`[labhinge] Stripe webhook ${event.type} handling failed`, (error as Error).message);
    return apiError(500, 'Handler failed');
  }
  return NextResponse.json({ received: true });
}
