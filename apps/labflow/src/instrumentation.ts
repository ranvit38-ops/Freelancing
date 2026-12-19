/**
 * Runs once when the server starts. Only the Node server has a database to
 * use; the import stays inside the check so the edge bundle never sees it.
 */
export async function register() {
  // On Vercel nothing keeps running between requests; Vercel Cron calls
  // /api/cron/notifications daily instead (vercel.json).
  if (process.env.NEXT_RUNTIME === 'nodejs' && !process.env.VERCEL) {
    const { startBillingClock } = await import('./server/billing-clock');
    startBillingClock();
  }
}
