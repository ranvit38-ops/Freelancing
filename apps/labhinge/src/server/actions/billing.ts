'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import Stripe from 'stripe';
import { isPlanId } from '@/lib/plans';
import { absoluteUrl } from '../mailer';
import { requireSession } from '../authz';
import * as q from '../queries';
import { syncSubscriptionFromStripe } from '../billing-sync';
import {
  BillingNotConfiguredError,
  StripeBillingError,
  billingProblem,
  cancelAtPeriodEnd,
  createCheckout,
  portalUrl,
  resumeSubscription,
} from '../stripe';
import type { ActionState } from './types';

/** Stripe and setup failures, said plainly; anything else is a real bug and is thrown. */
function billingFailure(error: unknown, after: string): ActionState | null {
  if (error instanceof BillingNotConfiguredError || error instanceof StripeBillingError) return { error: `${error.message} ${after}` };
  if (error instanceof Stripe.errors.StripeError) return { error: `Stripe said: ${error.message} ${after}` };
  return null;
}

/**
 * Sends an owner or admin to Stripe to subscribe. A lab already paying goes to
 * Stripe's Customer Portal to confirm the switch instead, so it is never
 * subscribed twice and Stripe works out the difference in price.
 */
export async function startCheckoutAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role === 'member') return { error: 'Only an owner or admin can change the plan for this lab.' };

  const plan = String(formData.get('plan') ?? '');
  const interval = formData.get('interval') === 'year' ? 'year' : 'month';
  if (!isPlanId(plan) || plan === 'free') return { error: 'Choose one of the paid plans.' };

  const problem = billingProblem();
  if (problem) return { error: `Payments are not configured on this deployment, so Stripe cannot open. Nothing was charged. ${problem}` };

  let url: string;
  try {
    const existing = await q.getSubscription(session);
    // Cancelled but still inside the paid period: the old subscription is
    // still Stripe's, set to end. A second one would bill twice for the same
    // weeks, so resume it instead, and switch plan on it if asked.
    const stillPaid =
      existing?.status === 'canceled' && existing.stripeSubscriptionId && existing.currentPeriodEnd && existing.currentPeriodEnd.getTime() > Date.now();
    if (stillPaid && existing.stripeSubscriptionId) {
      await resumeSubscription(existing.stripeSubscriptionId);
      await syncSubscriptionFromStripe(session.workspaceId, existing.stripeSubscriptionId);
      const same = existing.plan === plan && existing.billingInterval === interval;
      if (same || !existing.stripeCustomerId) {
        revalidatePath('/', 'layout');
        redirect('/billing?checkout=resumed');
      }
    }
    if (existing?.stripeSubscriptionId && existing.stripeCustomerId && (stillPaid || existing.status === 'active' || existing.status === 'past_due')) {
      url = await portalUrl({
        customerId: existing.stripeCustomerId,
        returnUrl: absoluteUrl('/api/stripe/return?changed=1'),
        change: { subscriptionId: existing.stripeSubscriptionId, plan, interval },
      });
    } else {
      url = await createCheckout({
        plan,
        interval,
        workspaceId: session.workspaceId,
        email: session.userEmail,
        customerId: existing?.stripeCustomerId ?? null,
        successUrl: `${absoluteUrl('/api/stripe/return')}?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: absoluteUrl('/billing?checkout=cancelled'),
      });
    }
  } catch (error) {
    const said = billingFailure(error, 'Nothing was charged.');
    if (said) return said;
    throw error;
  }
  redirect(url);
}

/** Stripe's Customer Portal: card, invoices and receipts. */
export async function openBillingPortalAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role === 'member') return { error: 'Only an owner or admin can manage billing.' };
  const existing = await q.getSubscription(session);
  if (!existing?.stripeCustomerId) return { error: 'This lab has not paid through Stripe yet.' };
  let url: string;
  try {
    url = await portalUrl({ customerId: existing.stripeCustomerId, returnUrl: absoluteUrl('/billing') });
  } catch (error) {
    const said = billingFailure(error, 'Nothing was changed.');
    if (said) return said;
    throw error;
  }
  redirect(url);
}

/**
 * Re-reads the plan from Stripe: the rescue for someone who has paid while
 * the workspace still says otherwise, which is what a lost webhook looks like.
 */
export async function syncBillingAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role === 'member') return { error: 'Only an owner or admin can refresh billing.' };
  const problem = billingProblem();
  if (problem) return { error: problem };
  try {
    const result = await syncSubscriptionFromStripe(session.workspaceId);
    if (!result.ok) return { error: result.reason };
    revalidatePath('/', 'layout');
    return { ok: true, message: `Stripe says this lab's plan is ${result.status}.` };
  } catch (error) {
    const said = billingFailure(error, 'Nothing was changed.');
    if (said) return said;
    throw error;
  }
}

/**
 * Cancels from inside Labhinge, in one step. Nothing more is charged; the
 * plan runs to the end of the period already paid for.
 */
export async function cancelPlanAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (session.role === 'member') return { error: 'Only an owner or admin can cancel the plan.' };
  if (formData.get('confirm') !== 'cancel') return { error: 'Tick the box to confirm.' };
  const existing = await q.getSubscription(session);
  if (!existing?.stripeSubscriptionId || existing.status === 'canceled') return { error: 'This lab has no paid plan to cancel.' };
  try {
    await cancelAtPeriodEnd(existing.stripeSubscriptionId);
    await syncSubscriptionFromStripe(session.workspaceId, existing.stripeSubscriptionId);
  } catch (error) {
    const said = billingFailure(error, 'The plan was not cancelled; try again, or cancel it from Manage billing.');
    if (said) return said;
    throw error;
  }
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Cancelled. Nothing more will be charged, and a confirmation is on its way by email.' };
}
