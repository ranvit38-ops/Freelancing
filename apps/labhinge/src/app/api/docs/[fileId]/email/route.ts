import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { markdownToDocx } from '@/lib/docx';
import { rateLimit } from '@/server/limits';
import { getSession } from '@/server/auth';
import { emailToLab } from '@/server/doc-mail';
import { readDocument } from '@/server/documents';
import { NotFoundInWorkspaceError } from '@/server/not-found';
import { FileGoneError } from '@/server/storage';

export const runtime = 'nodejs';

/** Emails the document, as a Word attachment, to people in the lab. */
async function post(request: Request, props: { params: Promise<{ fileId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again.');
  const limit = await rateLimit(`doc-email:${session.userId}`, { limit: 10, windowMs: 10 * 60_000 });
  if (!limit.ok) return apiError(429, `Try again in ${limit.retryAfterSec} seconds.`, { retryAfterSec: limit.retryAfterSec });

  const body = (await request.json().catch(() => ({}))) as { to?: unknown; note?: unknown };
  const to = Array.isArray(body.to) ? body.to.filter((x): x is string => typeof x === 'string') : [];
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : '';
  try {
    const doc = await readDocument(session, params.fileId);
    const result = await emailToLab(session, {
      recipientIds: to,
      subject: `${doc.title} (from ${session.userName} on Labhinge)`,
      text: [note, note ? '' : null, `${session.userName} sent you "${doc.title}" from ${session.workspaceName}. It is attached as a Word document.`, '', doc.body]
        .filter((line) => line !== null)
        .join('\n'),
      attachment: { filename: `${doc.title.replace(/[^\w .()-]+/g, '_')}.docx`, content: await markdownToDocx(doc.title, doc.body) },
    });
    return 'error' in result ? apiError(400, result.error, { hint: 'Choose people in this lab. If sending itself failed, check Settings → Email.' }) : NextResponse.json(result);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return apiError(404, error.message);
    if (error instanceof FileGoneError) return apiError(410, 'The text of this document is no longer stored.');
    throw error;
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
