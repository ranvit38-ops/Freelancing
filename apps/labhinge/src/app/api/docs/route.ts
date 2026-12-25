import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { MAX_BODY } from '@/lib/validation';
import { getSession } from '@/server/auth';
import { createDocument } from '@/server/documents';
import { blockedReason } from '@/server/paywall';

export const runtime = 'nodejs';

/**
 * Creates a document. From Files ("New document") it starts empty and is the
 * lab's; saved from a LabBot answer it starts private, because the answer may
 * draw on the asker's own direct messages. Either can be shared afterwards.
 */
async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again.');
  const blocked = await blockedReason(session, 'upload');
  if (blocked) return apiError(402, blocked);

  const body = (await request.json().catch(() => ({}))) as { title?: unknown; body?: unknown; private?: unknown };
  if (typeof body.body === 'string' && body.body.length > MAX_BODY) {
    return apiError(413, 'One document holds 200,000 characters at most.');
  }
  const id = await createDocument(session, {
    title: typeof body.title === 'string' ? body.title : '',
    body: typeof body.body === 'string' ? body.body : '',
    private: body.private !== false,
  });
  return NextResponse.json({ id, href: `/docs/${id}` });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
