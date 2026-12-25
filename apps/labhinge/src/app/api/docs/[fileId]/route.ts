import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { MAX_BODY } from '@/lib/validation';
import { getSession } from '@/server/auth';
import { saveDocument } from '@/server/documents';
import { NotFoundInWorkspaceError } from '@/server/not-found';
import { blockedReason } from '@/server/paywall';
import { DocumentConflictError } from '@/server/queries';

export const runtime = 'nodejs';

/** Saves a new version of a document anyone who can open it may edit. */
async function put(request: Request, props: { params: Promise<{ fileId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again. Your text is still on screen.');
  const blocked = await blockedReason(session);
  if (blocked) return apiError(402, blocked);

  const body = (await request.json().catch(() => null)) as
    | { title?: unknown; body?: unknown; baseUpdatedAt?: unknown }
    | null;
  if (!body || typeof body.body !== 'string') {
    return apiError(400, 'Nothing to save.');
  }
  // Refused, never cut: the editor would say "saved" over a document missing its end.
  if (body.body.length > MAX_BODY) {
    return apiError(413, 'Not saved: one document holds 200,000 characters at most. Move part of it into a second document.');
  }
  try {
    const saved = await saveDocument(session, params.fileId, {
      title: typeof body.title === 'string' ? body.title : '',
      body: body.body,
      baseUpdatedAt: typeof body.baseUpdatedAt === 'string' ? body.baseUpdatedAt : null,
    });
    revalidatePath('/files');
    return NextResponse.json(saved);
  } catch (error) {
    if (error instanceof DocumentConflictError) return apiError(409, error.message);
    if (error instanceof NotFoundInWorkspaceError) {
      return apiError(404, 'This document no longer exists, or it is not shared with you.');
    }
    throw error;
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ PUT: put });
