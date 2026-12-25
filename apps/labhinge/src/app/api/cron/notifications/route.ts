import { timingSafeEqual } from 'node:crypto';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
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
    return apiError(503, 'Set CRON_SECRET (on Vercel) or LABHINGE_CRON_SECRET, 16+ characters, to use this.', { hint: 'Whoever runs the site sets that secret. Then send it as "Authorization: Bearer <secret>".' });
  }
  const given = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const ok = secrets.some((secret) => {
    const want = Buffer.from(secret);
    return given.length === want.length && timingSafeEqual(given, want);
  });
  return ok ? null : apiError(401, 'Not allowed.', { hint: 'Send the scheduler secret set on the server as "Authorization: Bearer <secret>". A login does not work here.' });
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

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: run, POST: run });
