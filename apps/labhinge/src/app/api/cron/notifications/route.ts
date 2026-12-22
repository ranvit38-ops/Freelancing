import { timingSafeEqual } from 'node:crypto';
import { sendDueNotificationEmails } from '@/server/notify-email';
import { sendRenewalReminders } from '@/server/billing-sync';

export const dynamic = 'force-dynamic';

/**
 * The scheduled jobs: batched notification emails, and reminders before
 * yearly plans renew. Two ways in:
 *  - Vercel Cron (apps/labhinge/vercel.json) calls GET with
 *    "Authorization: Bearer $CRON_SECRET", a secret you set in Vercel.
 *  - Any other scheduler (a Render Cron Job every 15 minutes):
 *      curl -fsS -X POST -H "Authorization: Bearer $LABHINGE_CRON_SECRET" https://<your domain>/api/cron/notifications
 * Without either, notification emails still go out after ordinary use of the
 * app; the schedule only makes them prompt when the lab is quiet.
 */
function allowed(request: Request): Response | null {
  const secrets = [process.env.CRON_SECRET, process.env.LABHINGE_CRON_SECRET].filter((s): s is string => Boolean(s && s.length >= 16));
  if (!secrets.length) {
    return Response.json({ error: 'Set CRON_SECRET (on Vercel) or LABHINGE_CRON_SECRET, 16+ characters, to use this.' }, { status: 503 });
  }
  const given = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const ok = secrets.some((secret) => {
    const want = Buffer.from(secret);
    return given.length === want.length && timingSafeEqual(given, want);
  });
  return ok ? null : Response.json({ error: 'Not allowed.' }, { status: 401 });
}

async function run(request: Request) {
  const refused = allowed(request);
  if (refused) return refused;
  const emails = await sendDueNotificationEmails();
  const reminders = await sendRenewalReminders().catch((error: Error) => {
    console.error(`[labhinge] renewal reminders failed: ${error.message}`);
    return 0;
  });
  return Response.json({ ...emails, renewalReminders: reminders });
}

export const GET = run;
export const POST = run;
