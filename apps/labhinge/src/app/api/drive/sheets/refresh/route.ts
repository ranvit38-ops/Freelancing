import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { rateLimit } from '@/server/limits';
import { getSession } from '@/server/auth';
import { driveConfigured, refreshSheet } from '@/server/drive-import';
import { NotFoundInWorkspaceError } from '@/server/not-found';
import { blockedReason } from '@/server/paywall';
import { UploadRejected } from '@/server/uploads';

export const runtime = 'nodejs';

/** Copies a linked Google Sheet again and updates the datasets read from it. */
async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again.');
  if (!driveConfigured()) {
    return apiError(503, 'Google Sheets is not switched on for this site yet.');
  }
  const blocked = await blockedReason(session, 'upload');
  if (blocked) return apiError(402, blocked);
  const limit = await rateLimit(`drive:${session.userId}`, { limit: 10, windowMs: 60_000 });
  if (!limit.ok) return apiError(429, `Try again in ${limit.retryAfterSec} seconds.`, { retryAfterSec: limit.retryAfterSec });

  const body = (await request.json().catch(() => ({}))) as { accessToken?: unknown; fileId?: unknown };
  if (typeof body.accessToken !== 'string' || !body.accessToken) {
    return apiError(400, 'Google did not hand over access. Try again.');
  }
  if (typeof body.fileId !== 'string') return apiError(400, 'Which Sheet?');
  try {
    const result = await refreshSheet(session, body.fileId, body.accessToken);
    revalidatePath('/', 'layout');
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UploadRejected) {
      return apiError(error.status, error.message, {
        hint: error.status === 507 ? 'Delete files the lab no longer needs, or ask whoever runs the site to add storage.' : undefined,
      });
    }
    if (error instanceof NotFoundInWorkspaceError) return apiError(404, error.message);
    throw error;
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
