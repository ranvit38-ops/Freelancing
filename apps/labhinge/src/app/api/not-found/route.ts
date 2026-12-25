import { apiError } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

/** An /api address that does not exist answers in JSON, not with a web page. next.config.mjs sends them here. */
function notFound() {
  return apiError(404, 'There is no such endpoint.', { headers: { 'Cache-Control': 'no-store' } });
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
