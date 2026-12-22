/**
 * The in-memory rate limiter, for one long-running server. Call sites use
 * `rateLimit` from server/limits, which uses this on such a server and a
 * Postgres table on Vercel, where many short-lived copies of the app would
 * each keep their own counters.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Stops the map growing without bound on a long-lived server. */
const MAX_BUCKETS = 10_000;

export function rateLimit(
  key: string,
  { limit = 5, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {},
): { ok: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) if (now > b.resetAt) buckets.delete(k);
  }

  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  if (bucket.count >= limit) {
    return { ok: false, remaining: 0, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true, remaining: limit - bucket.count, retryAfterSec: 0 };
}

/**
 * Best-effort client IP from the usual proxy headers.
 *
 * Behind Cloudflare (Render's edge, by its users' reports; Render does not
 * document it), CF-Connecting-IP is overwritten with the address Cloudflare
 * actually saw, so a client cannot choose it. Anywhere else it is no more
 * trustworthy than the fallback. The first X-Forwarded-For hop is only a
 * fallback: Render and most proxies append to that
 * header rather than replace it, so its first entry is whatever the client
 * sent. Limits that guard something valuable must not rest on the IP alone.
 */
export function clientIp(headers: Headers): string {
  // On Vercel its edge sets this to the address it saw; a client cannot. Only
  // trusted there: anywhere else a client could send the header itself.
  if (process.env.VERCEL) {
    const vercel = headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
    if (vercel) return vercel;
  }
  const edge = headers.get('cf-connecting-ip')?.trim();
  if (edge) return edge;
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return headers.get('x-real-ip') ?? 'unknown';
}

/** For tests only. */
export function resetRateLimits() {
  buckets.clear();
}

/**
 * A filename safe to interpolate into a Content-Disposition header.
 *
 * Quotes end the value early and CR/LF would split the header entirely, so
 * both are removed rather than escaped.
 */
export function headerSafeFilename(name: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f"\\]/g, '')
    .trim();
  return cleaned.slice(0, 200) || 'download';
}

/**
 * A response body sent as a stream in 1 MB pieces. Vercel refuses buffered
 * function responses over 4.5 MB but not streamed ones, so exports and
 * downloads go through this.
 */
export function streamBody(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.byteLength) return controller.close();
      controller.enqueue(bytes.subarray(at, (at += 1 << 20)));
    },
  });
}
