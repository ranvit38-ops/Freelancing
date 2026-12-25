import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { buildLabExport } from '@/server/export';
import { headerSafeFilename, streamBody } from '@/lib/rate-limit';
import { rateLimit } from '@/server/limits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The lab's whole record as a zip. Owners and admins only: it is the lab's
 * data leaving in one piece, which is theirs to decide. A few an hour, since
 * each one reads every record and file.
 */
async function get() {
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');
  if (session.role === 'member') {
    return apiError(403, 'Only the lab’s owners and admins can export everything.');
  }
  const limit = await rateLimit(`export:${session.userId}`, { limit: 3, windowMs: 3_600_000 });
  if (!limit.ok) {
    return apiError(429, `Exports are limited to three an hour. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.`, { retryAfterSec: limit.retryAfterSec });
  }
  const { zip, filename } = await buildLabExport(session);
  return new NextResponse(streamBody(new Uint8Array(zip)), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(zip.byteLength),
      'Content-Disposition': `attachment; filename="${headerSafeFilename(filename)}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: get });
