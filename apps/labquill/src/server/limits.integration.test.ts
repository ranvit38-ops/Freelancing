import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

const hasDb = Boolean(process.env.DATABASE_URL);
const suite = hasDb ? describe : describe.skip;

suite('rate limits shared through the database (Vercel)', () => {
  const before = process.env.LABQUILL_RATE_LIMITS;
  afterAll(async () => {
    process.env.LABQUILL_RATE_LIMITS = before;
    const { pool } = await import('@/db');
    await pool.end();
  });

  it('allows the limit, refuses the next, and opens again after the window', async () => {
    process.env.LABQUILL_RATE_LIMITS = 'database';
    const { rateLimit } = await import('./limits');
    const key = `test:${randomUUID()}`;
    expect((await rateLimit(key, { limit: 2, windowMs: 400 })).ok).toBe(true);
    expect((await rateLimit(key, { limit: 2, windowMs: 400 })).ok).toBe(true);
    const third = await rateLimit(key, { limit: 2, windowMs: 400 });
    expect(third.ok).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThanOrEqual(0);
    await new Promise((r) => setTimeout(r, 500));
    expect((await rateLimit(key, { limit: 2, windowMs: 400 })).ok).toBe(true);
  });

  it('counts requests that arrive at the same moment, so none slip under the limit', async () => {
    process.env.LABQUILL_RATE_LIMITS = 'database';
    const { rateLimit } = await import('./limits');
    const key = `burst:${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 20 }, () => rateLimit(key, { limit: 5, windowMs: 60_000 })));
    expect(results.filter((r) => r.ok).length).toBe(5);
  });
});
