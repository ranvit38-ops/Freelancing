import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { rateLimit } from '@/server/limits';
import { getSession } from '@/server/auth';
import { driveConfigured, importDriveFiles, type PickedFile } from '@/server/drive-import';
import { blockedReason } from '@/server/paywall';
import { audienceFrom } from '@/server/sharing';

export const runtime = 'nodejs';

async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again.');
  if (!driveConfigured()) {
    return apiError(503, 'Google Drive import is not switched on for this site yet.');
  }
  const blocked = await blockedReason(session, 'upload');
  if (blocked) return apiError(402, blocked);
  const limit = await rateLimit(`drive:${session.userId}`, { limit: 10, windowMs: 60_000 });
  if (!limit.ok) return apiError(429, `Try again in ${limit.retryAfterSec} seconds.`, { retryAfterSec: limit.retryAfterSec });

  const body = (await request.json().catch(() => ({}))) as {
    accessToken?: unknown;
    files?: unknown;
    audience?: unknown;
    shareWith?: unknown;
  };
  if (typeof body.accessToken !== 'string' || !body.accessToken) {
    return apiError(400, 'Google did not hand over access. Try again.');
  }
  const files: PickedFile[] = Array.isArray(body.files)
    ? body.files
        .filter((f): f is PickedFile => typeof f?.id === 'string' && typeof f?.name === 'string')
        .map((f) => ({ id: f.id, name: f.name, mimeType: typeof f.mimeType === 'string' ? f.mimeType : '' }))
    : [];
  if (files.length === 0) return apiError(400, 'No files were picked.');

  // The same "who is it for" choice as an upload, carried as form fields.
  const form = new FormData();
  if (typeof body.audience === 'string') form.set('audience', body.audience);
  if (Array.isArray(body.shareWith)) for (const id of body.shareWith) if (typeof id === 'string') form.append('shareWith', id);

  const results = await importDriveFiles(session, body.accessToken, files, audienceFrom(form));
  revalidatePath('/files');
  return NextResponse.json({ results });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
