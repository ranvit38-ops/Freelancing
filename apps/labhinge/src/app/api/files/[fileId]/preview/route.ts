import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { NotFoundInWorkspaceError } from '@/server/authz';
import { getFileForDownload } from '@/server/queries';
import { getFile } from '@/server/storage';
import { canExtractText, fileText } from '@/server/ai/file-text';

export const runtime = 'nodejs';

/** The opening words of a file, for the hover preview. Same access check as a download. */
async function get(_request: Request, props: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await props.params;
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');
  try {
    const file = await getFileForDownload(session, fileId);
    const text =
      file.storageKey && canExtractText(file.filename) ? await fileText(file.storageKey, file.filename, getFile) : null;
    return NextResponse.json(
      { text: text ? text.slice(0, 1500) : null },
      { headers: { 'Cache-Control': 'private, max-age=60' } },
    );
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return apiError(404, error.message);
    return NextResponse.json({ text: null });
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: get });
