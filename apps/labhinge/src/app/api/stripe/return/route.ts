import { NextResponse } from 'next/server';
import { getSession } from '@/server/auth';
import { absoluteUrl } from '@/server/mailer';
import { syncFromCheckout, syncSubscriptionFromStripe } from '@/server/billing-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Where Stripe Checkout sends a customer after paying. The webhook is still
 * the main path, but it can be late, and the customer arrives here with the
 * session id: reading it now means the plan is live by the time they see the
 * page. The id proves nothing on its own: Stripe's record of it must name
 * this lab.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(absoluteUrl('/login'));
  const params = new URL(request.url).searchParams;
  const sessionId = params.get('session_id') ?? '';
  try {
    // Back from the Customer Portal after switching plan: re-read the lab's
    // own subscription. Back from Checkout: Stripe's record of that session.
    const result = params.has('changed')
      ? await syncSubscriptionFromStripe(session.workspaceId)
      : await syncFromCheckout(session.workspaceId, sessionId);
    if (!result.ok) {
      console.info(`[labhinge] Stripe return could not sync yet: ${result.reason}`);
      return NextResponse.redirect(absoluteUrl('/billing?checkout=pending'));
    }
  } catch (error) {
    console.error('[labhinge] Stripe return sync failed', (error as Error).message);
    return NextResponse.redirect(absoluteUrl('/billing?checkout=pending'));
  }
  return NextResponse.redirect(absoluteUrl('/billing?checkout=success'));
}
