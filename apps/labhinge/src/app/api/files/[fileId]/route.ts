import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { NotFoundInWorkspaceError } from '@/server/authz';
import { getFileForDownload } from '@/server/queries';
import { FileGoneError, getFile } from '@/server/storage';
import { headerSafeFilename, streamBody } from '@/lib/rate-limit';
import { contentTypeFor } from '@/lib/file-check';

export const runtime = 'nodejs';

/**
 * Types safe to render in the page rather than download. Deliberately narrow:
 * no HTML, no SVG, nothing the browser will execute.
 */
const RENDERABLE = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

/**
 * Files are served through the app, never from a public bucket URL, so
 * workspace membership is checked on every download.
 */
async function get(request: Request, props: { params: Promise<{ fileId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');

  try {
    const file = await getFileForDownload(session, params.fileId);
    // Links have no bytes of their own, send the viewer to the source.
    if (!file.storageKey) {
      if (!file.sourceUrl) {
        return apiError(404, 'This attachment has no content', { hint: 'Nothing is stored for this attachment. Upload the file again.' });
      }
      // Re-check the scheme at redirect time. The URL was validated on the way
      // in, but a redirect to attacker-chosen content is worth guarding twice.
      let target: URL;
      try {
        target = new URL(file.sourceUrl);
      } catch {
        return apiError(400, 'This attachment has an unusable link', { hint: 'The saved link is not a valid http or https address. Add the attachment again with a working link.' });
      }
      if (target.protocol !== 'https:' && target.protocol !== 'http:') {
        return apiError(400, 'This attachment has an unusable link', { hint: 'The saved link is not a valid http or https address. Add the attachment again with a working link.' });
      }
      return NextResponse.redirect(target.toString(), 302);
    }
    const body = await getFile(file.storageKey);
    // From the extension, which uploads are checked against, rather than the
    // type stored with older files, which came from the uploader's browser.
    const type = contentTypeFor(file.filename);
    return new NextResponse(streamBody(new Uint8Array(body)), {
      headers: {
        'Content-Type': type,
        'Content-Length': String(file.byteSize),
        // `attachment` by default, because uploaded HTML or SVG served inline
        // would execute on our origin. Only the media types below are shown in
        // place, and only when the stored type is exactly one of them: a file
        // named .mp4 carrying HTML still arrives as a download.
        'Content-Disposition': `${
          RENDERABLE.has(type) && !new URL(request.url).searchParams.has('download') ? 'inline' : 'attachment'
        }; filename="${headerSafeFilename(file.filename)}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        // A second wall behind the checks: opened directly, a file runs no
        // script and reaches nothing. PDFs are left out because the browser's
        // own viewer will not open inside a sandbox.
        'Content-Security-Policy':
          type === 'application/pdf'
            ? "frame-ancestors 'self'"
            : "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'",
      },
    });
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) {
      return apiError(404, error.message);
    }
    // Opened from a link in the browser, so a readable page beats raw JSON.
    if (error instanceof FileGoneError) {
      return new NextResponse(error.message, {
        status: 410,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    throw error;
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: get });
