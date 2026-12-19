-- Rate-limit counters shared by every server instance. On a host that runs
-- many short-lived copies of the app (Vercel), counters in memory would give
-- each copy its own allowance, so login and AI limits live here instead.
CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_reset_idx ON rate_limits (reset_at);
