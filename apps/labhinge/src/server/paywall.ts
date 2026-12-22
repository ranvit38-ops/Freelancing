import { redirect } from 'next/navigation';
import {
  PLANS,
  canWrite,
  effectivePlan,
  formatLimitBytes,
  limitsFor,
  toSubscriptionState,
  type Limits,
  type PlanId,
  paymentOverdue,
  type SubscriptionState,
  TRYING_AI_PER_MONTH,
} from '@/lib/plans';
import { syncSubscriptionFromStripe } from './billing-sync';
import { billingProblem } from './stripe';
import { PILOT_PLAN, pilotMode } from '@/lib/pilot';
import { getSubscription, getSubscriptionByWorkspace, usageCounts } from './queries';
import type { SessionContext } from './auth';

/**
 * The paywall.
 *
 * Two separate ideas, deliberately kept apart:
 *
 *  - **Read-only.** A *paid* plan that lapsed stops accepting writes. Records
 *    stay readable and nothing is ever deleted, a research tool that destroys
 *    data on a timer is one no lab will trust, and it does not convert anyone.
 *  - **Free limits.** The free plan writes fine, up to small caps.
 *
 * Every check runs server-side, in the layout and again in each write action,
 * so there is no client state to tamper with and no route to reach directly.
 */

export type WorkspacePlan = {
  state: SubscriptionState | null;
  plan: PlanId;
  limits: Limits;
  writable: boolean;
};

/**
 * Local override for exploring the paid product without paying.
 *
 * Refused outright in production, so this can never ship as a backdoor: the
 * check is on NODE_ENV, which the hosting platform sets, not on anything a
 * request can influence.
 */
function paywallDisabled(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.LABHINGE_DISABLE_PAYWALL === '1';
}

/**
 * The plan for a workspace nobody is signed into yet.
 *
 * Someone arriving on a join link has no session scoped to that lab, but the
 * seat limit still has to be read from that lab's plan and not from a default.
 * Every override above applies identically, which is the point of routing both
 * callers through one function.
 */
export async function workspacePlanById(workspaceId: string): Promise<WorkspacePlan> {
  return planFrom(() => getSubscriptionByWorkspace(workspaceId));
}

export async function workspacePlan(session: SessionContext): Promise<WorkspacePlan> {
  return planFrom(() => getSubscription(session));
}

async function planFrom(
  load: () => Promise<Awaited<ReturnType<typeof getSubscription>>>,
): Promise<WorkspacePlan> {
  // A pilot deployment gives every workspace the top plan, free and with no
  // end date. Kept separate from paywallDisabled on purpose: that one is a
  // local convenience and refuses to run in production, while this one is only
  // useful in production, which is exactly why it must be its own deliberate
  // switch rather than a loosened guard on the other.
  if (pilotMode()) {
    return {
      state: null,
      plan: PILOT_PLAN,
      limits: { ...PLANS[PILOT_PLAN].limits, aiPerMonth: TRYING_AI_PER_MONTH },
      writable: true,
    };
  }

  if (paywallDisabled()) {
    return {
      state: null,
      plan: 'department',
      limits: PLANS.department.limits,
      writable: true,
    };
  }

  let row = await load();
  let state = toSubscriptionState(row);
  // The month ran out with no renewal recorded. Before treating that as "not
  // paid", ask Stripe: a renewal whose webhook was lost must not cost a lab
  // that paid its plan. Asked at most every 15 minutes per lab.
  if (row?.stripeSubscriptionId && state && paymentOverdue(state) && !billingProblem() && dueForCheck(row.workspaceId)) {
    try {
      await syncSubscriptionFromStripe(row.workspaceId, row.stripeSubscriptionId);
      row = await load();
      state = toSubscriptionState(row);
    } catch (error) {
      console.warn(`[labhinge] could not re-check the plan with Stripe: ${(error as Error).message}`);
    }
  }
  return {
    state,
    plan: effectivePlan(state),
    limits: limitsFor(state),
    writable: canWrite(state),
  };
}

const lastChecked = new Map<string, number>();
function dueForCheck(workspaceId: string): boolean {
  const now = Date.now();
  if (now - (lastChecked.get(workspaceId) ?? 0) < 15 * 60_000) return false;
  lastChecked.set(workspaceId, now);
  return true;
}

/** Read access is never blocked; only writes are. */
export async function requireWorkspace(session: SessionContext): Promise<WorkspacePlan> {
  return workspacePlan(session);
}

/**
 * Whether the plan includes a feature, without redirecting.
 *
 * Pages render an upgrade panel, which sells better than a bounce. Actions and
 * API routes need a plain answer they can refuse with, and they need it even
 * when the page around them has been bypassed entirely.
 */
export async function hasFeature(
  session: SessionContext,
  feature: 'compare' | 'researchMemory' | 'pptxExport' | 'pubmed' | 'discussion',
): Promise<boolean> {
  const { limits } = await workspacePlan(session);
  return Boolean(limits[feature]);
}

/** The sentence shown when a plan does not include something. */
export function featureNotIncluded(name: string): string {
  return `${name} is not on your current plan. See plans to add it; nothing already recorded is affected.`;
}

/** A feature the current plan does not include. */
export async function requireFeature(
  session: SessionContext,
  feature: 'compare' | 'researchMemory' | 'pptxExport' | 'pubmed' | 'discussion',
): Promise<void> {
  const { limits } = await workspacePlan(session);
  if (!limits[feature]) redirect('/billing?upgrade=' + feature);
}

/**
 * Reason this workspace cannot write right now, or null.
 *
 * `adding` names what is about to be created so the per-plan cap for that thing
 * is checked too, a free workspace at ten experiments may still post a note.
 */
export async function blockedReason(
  session: SessionContext,
  adding?: 'project' | 'experiment' | 'upload',
): Promise<string | null> {
  const { plan, limits, writable } = await workspacePlan(session);

  if (!writable) {
    return 'This lab is read-only because its plan has ended. Everything already recorded stays readable. Choose a plan to write again.';
  }
  if (!adding) return null;

  const usage = await usageCounts(session);
  const upgrade = ` Upgrade to ${PLANS.lab.name} for unlimited.`;

  if (adding === 'project' && limits.projects !== null && usage.projects >= limits.projects) {
    return `The ${PLANS[plan].name} plan allows ${limits.projects} project${limits.projects === 1 ? '' : 's'}.${upgrade}`;
  }
  if (
    adding === 'experiment' &&
    limits.experiments !== null &&
    usage.experiments >= limits.experiments
  ) {
    return `The ${PLANS[plan].name} plan allows ${limits.experiments} experiments.${upgrade}`;
  }
  if (
    adding === 'upload' &&
    limits.storageBytes !== null &&
    usage.storageBytes >= limits.storageBytes
  ) {
    return `The ${PLANS[plan].name} plan includes ${formatLimitBytes(limits.storageBytes)} of uploads, which this lab has used.${upgrade}`;
  }
  return null;
}
