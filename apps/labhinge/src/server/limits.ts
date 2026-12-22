import { pool } from '@/db';
import { rateLimit as memoryLimit } from '@/lib/rate-limit';

export type LimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

/**
 * Where counters live. One long-running server (Render, Docker, `npm run dev`)
 * keeps them in memory. On Vercel, many short-lived copies of the app run at
 * once and each would keep its own count, so a limit of 10 would really be 10
 * per copy: there they live in Postgres, shared by all. Set
 * LABHINGE_RATE_LIMITS=database to use Postgres anywhere.
 */
export function limitsInDatabase(): boolean {
  return process.env.LABHINGE_RATE_LIMITS === 'database' || Boolean(process.env.VERCEL);
}

/**
 * Counts one attempt against `key` and says whether it is allowed. In the
 * database it is one atomic statement, so two requests at the same moment
 * cannot both slip under the limit.
 */
export async function rateLimit(
  key: string,
  { limit = 5, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {},
): Promise<LimitResult> {
  if (!limitsInDatabase()) return memoryLimit(key, { limit, windowMs });
  const { rows } = await pool.query<{ count: number; reset_at: Date }>(
    `insert into rate_limits (key, count, reset_at)
       values ($1, 1, now() + ($2::int * interval '1 millisecond'))
     on conflict (key) do update set
       count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at <= now() then excluded.reset_at else rate_limits.reset_at end
     returning count, reset_at`,
    [key.slice(0, 300), windowMs],
  );
  // Now and then, clear counters whose window has passed.
  if (Math.random() < 0.01) void pool.query('delete from rate_limits where reset_at < now()').catch(() => {});
  const row = rows[0]!;
  const retryAfterSec = Math.max(0, Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000));
  return row.count <= limit
    ? { ok: true, remaining: limit - row.count, retryAfterSec: 0 }
    : { ok: false, remaining: 0, retryAfterSec };
}
