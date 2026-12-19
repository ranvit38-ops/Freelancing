import { formatDate } from '@/lib/display';
import { PLANS, isPlanId } from '@/lib/plans';
import {
  renewalReminderEmail,
  subscriptionCancelledEmail,
  subscriptionStartedEmail,
} from './account-emails';
import { absoluteUrl, sendEmail } from './mailer';
import type Stripe from 'stripe';
import {
  getCheckoutSession,
  getStripeSubscription,
  mapStripeStatus,
  periodEndOf,
  planForPrice,
  priceFor,
  priceIdOf,
  type Interval,
  type PaidPlanId,
} from './stripe';
import {
  applySubscriptionEvent,
  billingContacts,
  claimBillingNotice,
  claimDueRenewalReminders,
  getSubscriptionByWorkspace,
} from './queries';

/**
 * Writes what Stripe says about a workspace's subscription.
 *
 * Stripe is the only authority on who has paid. This exists so that authority
 * can be *asked*, from the return redirect, a webhook, or the refresh button,
 * rather than only listened for: a webhook that never arrives is the failure
 * that costs a real customer.
 */

export type SyncResult = { ok: true; plan: string | null; status: string } | { ok: false; reason: string };

/** Stores one subscription for the lab it says it pays for, and sends the notice it calls for. */
export async function storeSubscription(workspaceId: string, sub: Stripe.Subscription): Promise<SyncResult> {
  // The lab id is put on the subscription by this server when Checkout is
  // created, and read back from Stripe's own copy, so no browser can steer it.
  if (sub.metadata?.workspaceId !== workspaceId) return { ok: false, reason: 'That subscription belongs to a different lab.' };

  const status = mapStripeStatus(sub);
  if (status === 'none') return { ok: false, reason: 'Stripe has not finished setting up the subscription yet.' };

  const existing = await getSubscriptionByWorkspace(workspaceId);
  // An older, ended subscription must not overwrite the one that replaced it.
  if (
    existing?.stripeSubscriptionId &&
    existing.stripeSubscriptionId !== sub.id &&
    existing.status === 'active' &&
    status === 'canceled'
  ) {
    return { ok: true, plan: existing.plan, status: existing.status };
  }

  const mapped = planForPrice(priceIdOf(sub));
  const currentPeriodEnd = periodEndOf(sub) ?? (existing?.stripeSubscriptionId === sub.id ? existing.currentPeriodEnd : null);
  // An unknown price is never a plan: only the six this deployment sells count.
  const plan = mapped?.plan ?? null;
  const interval = mapped?.interval ?? null;
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;

  await applySubscriptionEvent({
    workspaceId,
    plan,
    status,
    currentPeriodEnd,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    billingInterval: interval,
  });

  if (plan && interval && (status === 'active' || status === 'canceled')) {
    // A change of plan or period is a change of terms, so it gets its own confirmation.
    const state = status === 'active' ? `${sub.id}:active:${plan}:${interval}` : `${sub.id}:canceled`;
    if (await claimBillingNotice(workspaceId, state)) {
      await notify(workspaceId, status === 'active' ? subscriptionStartedEmail : subscriptionCancelledEmail, {
        plan,
        interval,
        date: currentPeriodEnd,
      });
    }
  }
  return { ok: true, plan, status };
}

/** Asks Stripe directly what this workspace is paying for, and records it. */
export async function syncSubscriptionFromStripe(workspaceId: string, subscriptionId?: string | null): Promise<SyncResult> {
  const id = subscriptionId ?? (await getSubscriptionByWorkspace(workspaceId))?.stripeSubscriptionId;
  if (!id) return { ok: false, reason: 'This lab has no Stripe subscription yet.' };
  return storeSubscription(workspaceId, await getStripeSubscription(id));
}

/**
 * Where Checkout sends the customer back: the session id is only a handle.
 * Stripe's own record of it must name this lab, and its subscription must too.
 */
export async function syncFromCheckout(workspaceId: string, sessionId: string): Promise<SyncResult> {
  const session = await getCheckoutSession(sessionId);
  if (session.client_reference_id !== workspaceId) return { ok: false, reason: 'That checkout was for a different lab.' };
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  if (!subId) return { ok: false, reason: 'Stripe has not finished setting up the subscription yet.' };
  return syncSubscriptionFromStripe(workspaceId, subId);
}

/** Emails a lab's owners and admins about its billing. Never throws: billing must not fail on email. */
async function notify(
  workspaceId: string,
  build: typeof subscriptionStartedEmail,
  input: { plan: PaidPlanId; interval: Interval; date: Date | null },
) {
  let billingLink: string;
  let termsLink: string;
  try {
    billingLink = absoluteUrl('/billing');
    termsLink = absoluteUrl('/terms');
  } catch (error) {
    console.warn(`[labquill] billing notice not sent: ${(error as Error).message}`);
    return;
  }
  const contacts = await billingContacts(workspaceId);
  for (const contact of contacts) {
    const email = build({
      name: contact.name,
      labName: contact.labName,
      planName: PLANS[input.plan].name,
      price: `$${priceFor(input.plan, input.interval).toLocaleString('en-US')}`,
      interval: input.interval,
      date: input.date ? formatDate(input.date) : null,
      billingLink,
      termsLink,
    });
    await sendEmail({ to: contact.email, ...email }).catch((error: Error) =>
      console.warn(`[labquill] billing notice to ${contact.email} not sent: ${error.message}`),
    );
  }
}

/** Sends the reminders due before yearly renewals. Safe to run on any schedule, on any number of servers. */
export async function sendRenewalReminders(): Promise<number> {
  const due = await claimDueRenewalReminders();
  for (const row of due) {
    if (!row.plan || !isPlanId(row.plan) || row.plan === 'free') continue;
    await notify(row.workspaceId, renewalReminderEmail, { plan: row.plan, interval: 'year', date: row.renewsOn });
  }
  return due.length;
}
