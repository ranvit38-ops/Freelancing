import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { blockedReason } from '@/server/paywall';
import * as q from '@/server/queries';
import { NotFoundInWorkspaceError } from '@/server/not-found';
import { FileRejectedError, StorageFullError, isAllowedUpload, maxBytesFor, putFile } from '@/server/storage';
import { audienceFrom, shareFile, type Audience } from '@/server/sharing';
import { dmParticipants } from '@/lib/dm';

export const runtime = 'nodejs';

/**
 * An upload shared in the lab channel, belonging to the workspace rather than
 * to one run.
 *
 * Deliberately does not parse the file into a dataset. A number worth charting
 * belongs on the experiment that produced it, where the conditions sit beside
 * it; this route exists for the other kind of file, the one you are showing
 * somebody.
 */
async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');

  const blocked = await blockedReason(session, 'upload');
  if (blocked) return apiError(402, blocked);

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return apiError(400, 'Choose a file to share.');
  }
  const cap = maxBytesFor(file.name);
  if (file.size > cap) {
    return apiError(413, `${file.name} is too large. The limit for this kind of file is ${cap / (1024 * 1024)} MB.`);
  }
  if (!isAllowedUpload(file.name)) {
    return apiError(415, `${file.name} is not a supported file type.`, { hint: 'Save the file in a common format such as PDF, CSV, XLSX or PNG and send it again.' });
  }

  // Who it is for. From the Files page: everyone, only me, or chosen people,
  // and those people are told. From a chat: the conversation it is dropped
  // into decides, and the chat message itself is the announcement, so no
  // second one is posted here.
  const dm = String(form.get('dmKey') ?? '');
  const dmPeople = dm ? dmParticipants(dm) : null;
  if (dm && !dmPeople?.includes(session.userId)) {
    return apiError(400, 'That conversation does not exist.');
  }
  // Uploaded straight into a project's or protocol's folder: those are read by
  // the whole lab, so the file is shared with everyone.
  const projectId = String(form.get('projectId') ?? '');
  const protocolId = String(form.get('protocolId') ?? '');
  const folder = String(form.get('folder') ?? '').trim() || null;
  const filed = Boolean(projectId || protocolId);
  const audience: Audience = dmPeople
    ? { kind: 'people', userIds: dmPeople }
    : filed
      ? { kind: 'everyone' }
      : audienceFrom(form);
  try {
    if (projectId) await q.getProject(session, projectId);
    if (protocolId) await q.getProtocolWithVersions(session, protocolId);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return apiError(404, error.message);
    throw error;
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let storageKey: string;
  try {
    storageKey = await putFile(session.workspaceId, file.name, bytes);
  } catch (error) {
    if (error instanceof StorageFullError) return apiError(507, error.message, { hint: 'Delete files the lab no longer needs, or ask whoever runs the site to add storage.' });
    if (error instanceof FileRejectedError) return apiError(415, error.message, { hint: 'Check that the file opens and that its contents match its extension, then send it again.' });
    throw error;
  }
  const fileId = await q.recordFile(session, {
    filename: file.name,
    contentType: file.type || 'application/octet-stream',
    byteSize: bytes.byteLength,
    storageKey,
    private: audience.kind !== 'everyone',
  });
  if (projectId) await q.addFileToProject(session, projectId, fileId, folder);
  if (protocolId) await q.addFileToProtocol(session, protocolId, fileId);
  if (projectId) revalidatePath(`/projects/${projectId}`);
  if (protocolId) revalidatePath(`/protocols/${protocolId}`);
  const announce = form.get('announce') === '1' && !dmPeople;
  const shared = await shareFile(session, { id: fileId, filename: file.name }, audience, { announce });

  revalidatePath('/team');
  revalidatePath('/files');
  revalidatePath('/chat');
  return NextResponse.json({ fileId, filename: file.name, sharedWith: shared.sharedWith.length, dmKey: shared.dmKey });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
