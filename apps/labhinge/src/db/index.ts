import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { env } from '@/lib/env';
import { isConnectFailure } from './connection-errors';

declare global {
  var __labhingePool: Pool | undefined;
}

function createPool(): Pool {
  const pool = new Pool({
    connectionString: env().DATABASE_URL,
    // Each copy of the app on Vercel opens its own pool, and many run at once:
    // keep each small so together they stay inside the database's limit. Use
    // Neon's "pooled" connection string there.
    max: process.env.VERCEL ? 3 : 10,
    // Hosted Postgres (Neon, Supabase, Render) closes connections it thinks
    // are idle, and a free Neon database goes to sleep after five quiet
    // minutes. Letting ours go after ten seconds means the pool is never
    // holding a connection the server has already hung up on.
    idleTimeoutMillis: 10_000,
    // A sleeping database takes a few seconds to wake. Long enough for that,
    // short enough that a real outage shows an error instead of hanging.
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
  });

  // Without a listener, a connection the database drops while it sits in the
  // pool is an unhandled 'error' event, and Node kills the whole server for
  // it. The pool discards that connection by itself; all we must do is not
  // crash.
  pool.on('error', (error) => {
    console.warn(`[labhinge] database connection dropped while idle: ${error.message}`);
  });

  // A connection that could not even be opened sent nothing, so trying once
  // more cannot run a query twice. This is what covers the database waking up.
  const query = pool.query.bind(pool) as (...args: unknown[]) => Promise<unknown>;
  (pool as unknown as { query: typeof query }).query = async (...args: unknown[]) => {
    try {
      return await query(...args);
    } catch (error) {
      if (!isConnectFailure(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750));
      return query(...args);
    }
  };
  return pool;
}

// Next dev reloads modules; reuse one pool so we don't exhaust connections.
const pool = globalThis.__labhingePool ?? createPool();

if (process.env.NODE_ENV !== 'production') globalThis.__labhingePool = pool;

export const db = drizzle(pool, { schema });
export { pool, schema };
