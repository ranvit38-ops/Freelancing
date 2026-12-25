'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { normaliseSampleCode } from '@/lib/normalise';
import { parseSampleIdList } from '@/lib/bulk-input';
import {
  MAX_BODY,
  experimentSchema,
  parseSampleCodes,
  projectSchema,
  protocolSchema,
  protocolVersionSchema,
  sampleSchema,
  zipConditions,
} from '@/lib/validation';
import { requireSession, NotFoundInWorkspaceError } from '../authz';
import type { SessionContext } from '../auth';
import { InUseError } from '../not-found';
import { canExtractText, extract } from '@/server/ai/file-text';
import { FileRejectedError, StorageFullError, isAllowedUpload, maxBytesFor, putFile, removeFile } from '../storage';
import { UploadRejected, attachStoredFile, storeExperimentFile } from '../uploads';
import { blockedReason } from '../paywall';
import * as q from '../queries';
import { fieldErrorsFrom, formObject, type ActionState } from './types';

/** Repeatable inputs that must stay arrays even with a single row. */
const CONDITION_KEYS = ['conditionName', 'conditionValue', 'conditionUnit'] as const;

/** Turns an authorisation miss into a form error instead of a 500. */
async function guard<T>(run: () => Promise<T>): Promise<T | ActionState> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: error.message };
    throw error;
  }
}

/* ── projects ───────────────────────────────────────────────────────────── */

export async function createProjectAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session, 'project');
  if (blocked) return { error: blocked };
  const parsed = projectSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const projectId = await q.createProject(session, parsed.data);
  revalidatePath('/projects');
  // Named from the record-an-experiment screen: go straight back to it.
  if (formData.get('then') === 'record') {
    const file = String(formData.get('file') ?? '');
    redirect(`/experiments/new?project=${projectId}${file ? `&file=${encodeURIComponent(file)}` : ''}`);
  }
  redirect(`/projects/${projectId}`);
}

export async function updateProjectAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const projectId = String(formData.get('projectId') ?? '');
  const parsed = projectSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const result = await guard(() => q.updateProject(session, projectId, parsed.data));
  if (result && typeof result === 'object' && 'error' in result) return result;
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

export async function deleteProjectAction(formData: FormData) {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  await q.deleteProject(session, String(formData.get('projectId') ?? ''));
  revalidatePath('/projects');
  redirect('/projects');
}

/* ── experiments ────────────────────────────────────────────────────────── */

/**
 * Writes every part of an experiment record that lives in a normalised table.
 * Shared by create and edit so the two screens cannot drift apart.
 */
async function writeExperimentDetail(
  session: Awaited<ReturnType<typeof requireSession>>,
  experimentId: string,
  projectId: string,
  data: ReturnType<typeof experimentSchema.parse>,
  formData: FormData,
) {
  await q.replaceConditions(session, experimentId, zipConditions(data));

  // The form no longer asks for sample IDs. Only a form that still sends them
  // changes them, so saving an older run does not wipe the samples it has.
  if (formData.has('sampleCodes')) {
    const codes = parseSampleCodes(data.sampleCodes).map(normaliseSampleCode);
    const sampleIds = await q.ensureSamples(session, codes, projectId);
    await q.setExperimentSamples(session, experimentId, sampleIds);
  }

  await q.upsertResult(session, experimentId, {
    summary: data.summary,
    observations: data.observations,
    conclusion: data.conclusion,
    nextSteps: data.nextSteps,
  });
}

export async function createExperimentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session, 'experiment');
  if (blocked) return { error: blocked };
  const projectId = String(formData.get('projectId') ?? '');
  const parsed = experimentSchema.safeParse(formObject(formData, CONDITION_KEYS));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  let experimentId: string;
  try {
    experimentId = await q.createExperiment(session, projectId, {
      title: parsed.data.title,
      objective: parsed.data.objective,
      hypothesis: parsed.data.hypothesis,
      dataLocation: parsed.data.dataLocation,
      performedOn: parsed.data.performedOn,
      status: parsed.data.status,
      protocolVersionId: parsed.data.protocolVersionId,
      protocolNotes: parsed.data.protocolNotes,
      repeatsExperimentId: parsed.data.repeatsExperimentId,
    });
    await writeExperimentDetail(session, experimentId, projectId, parsed.data, formData);
    if (parsed.data.notes) await q.addNote(session, experimentId, parsed.data.notes);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: error.message };
    throw error;
  }

  // Files dropped on the form that produced this draft. Attached after the
  // record exists, and deliberately after the try above: the experiment is
  // saved by now, so a rejected file must not read as "nothing was saved".
  // A file picked from the lab's Files: already stored, so it is attached
  // rather than uploaded again.
  const existingFileId = String(formData.get('existingFileId') ?? '');
  if (existingFileId) {
    try {
      await attachStoredFile(session, experimentId, existingFileId);
    } catch (error) {
      if (!(error instanceof NotFoundInWorkspaceError)) throw error;
    }
  }

  const dropped = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  for (const file of dropped) {
    try {
      await storeExperimentFile(session, experimentId, file);
    } catch (error) {
      if (error instanceof UploadRejected || error instanceof NotFoundInWorkspaceError) {
        // The experiment stands; the researcher can attach this one by hand.
        continue;
      }
      throw error;
    }
  }

  revalidatePath(`/projects/${projectId}`);
  redirect(`/experiments/${experimentId}`);
}

export async function updateExperimentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const experimentId = String(formData.get('experimentId') ?? '');
  const parsed = experimentSchema.safeParse(formObject(formData, CONDITION_KEYS));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  try {
    const existing = await q.getExperiment(session, experimentId);
    await q.updateExperiment(session, experimentId, {
      title: parsed.data.title,
      objective: parsed.data.objective,
      hypothesis: parsed.data.hypothesis,
      dataLocation: parsed.data.dataLocation,
      performedOn: parsed.data.performedOn,
      status: parsed.data.status,
      protocolVersionId: parsed.data.protocolVersionId,
      protocolNotes: parsed.data.protocolNotes,
      repeatsExperimentId:
        parsed.data.repeatsExperimentId === experimentId ? null : parsed.data.repeatsExperimentId,
    });
    await writeExperimentDetail(session, experimentId, existing.projectId, parsed.data, formData);
    if (parsed.data.notes) await q.addNote(session, experimentId, parsed.data.notes);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/experiments/${experimentId}`);
  redirect(`/experiments/${experimentId}`);
}

export async function setExperimentStatusAction(formData: FormData) {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  const experimentId = String(formData.get('experimentId') ?? '');
  const status = String(formData.get('status') ?? '');
  const parsed = experimentSchema.shape.status.safeParse(status);
  if (!parsed.success) return;
  await q.updateExperiment(session, experimentId, { status: parsed.data });
  revalidatePath(`/experiments/${experimentId}`);
}

export async function addNoteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const experimentId = String(formData.get('experimentId') ?? '');
  const body = String(formData.get('body') ?? '').trim();
  if (body === '') return { error: 'Write the note first.' };
  if (body.length > MAX_BODY) return { error: 'Not saved: one note holds 200,000 characters at most. Split it, or attach it as a file.' };
  await q.addNote(session, experimentId, body);
  revalidatePath(`/experiments/${experimentId}`);
  return { ok: true };
}

export async function deleteNoteAction(formData: FormData) {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  const experimentId = String(formData.get('experimentId') ?? '');
  await q.deleteNote(session, experimentId, String(formData.get('noteId') ?? ''));
  revalidatePath(`/experiments/${experimentId}`);
}

export async function deleteExperimentAction(formData: FormData) {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  const experimentId = String(formData.get('experimentId') ?? '');
  const { projectId } = await q.getExperiment(session, experimentId);
  await q.deleteExperiment(session, experimentId);
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}`);
}

/* ── samples ────────────────────────────────────────────────────────────── */

export async function createSampleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  // One ID, a list (one per line or comma separated) or a range such as
  // "S-101 to S-120": the rest of the form applies to every one of them.
  const codes = [...new Set(parseSampleIdList(String(formData.get('code') ?? '')).map(normaliseSampleCode))];
  const parsed = sampleSchema.safeParse({ ...formObject(formData), code: codes[0] ?? '' });
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const tooLong = codes.find((c) => c.length > 64);
  if (tooLong) return { fieldErrors: { code: `${tooLong.slice(0, 20)}… is longer than 64 characters.` } };

  const { code: _first, ...shared } = parsed.data;
  if (codes.length === 1) {
    const sampleId = await q.createSample(session, { ...shared, code: codes[0]! });
    revalidatePath('/samples');
    redirect(`/samples/${sampleId}`);
  }
  const { created, existing } = await q.createSamples(session, codes, shared);
  revalidatePath('/samples');
  const params = new URLSearchParams({ created: String(created.length) });
  if (existing.length) params.set('existing', existing.slice(0, 20).join(', ') + (existing.length > 20 ? ` and ${existing.length - 20} more` : ''));
  redirect(`/samples?${params}`);
}

/* ── protocols ──────────────────────────────────────────────────────────── */

/**
 * The Word or PDF that is the protocol, when one was chosen in the form's
 * file input. Stored like any other upload and shared with the lab, because
 * everyone running the protocol needs to open it.
 */
async function storeProtocolUpload(
  session: SessionContext,
  formData: FormData,
): Promise<{ fileId: string | null; text?: string | null } | { error: string }> {
  const upload = formData.get('protocolFile');
  if (!(upload instanceof File) || upload.size === 0) return { fileId: null };
  if (!isAllowedUpload(upload.name)) return { error: `${upload.name} is not a supported file type.` };
  if (upload.size > maxBytesFor(upload.name)) {
    return { error: `${upload.name} is too large. The limit is ${maxBytesFor(upload.name) / (1024 * 1024)} MB.` };
  }
  try {
    const bytes = Buffer.from(await upload.arrayBuffer());
    const storageKey = await putFile(session.workspaceId, upload.name, bytes);
    const fileId = await q.recordFile(session, {
      filename: upload.name,
      contentType: upload.type || 'application/octet-stream',
      byteSize: bytes.byteLength,
      storageKey,
    });
    // The words of a Word, text or Markdown file become the method, so the
    // page, search and LabBot all read what the file says. A PDF stays the
    // method as a file: its text cannot be pulled out reliably here.
    // All of it: fileText keeps only the start, which is enough for LabBot and
    // would leave a method without its last steps. Too long to hold as text, it
    // stays a file, like a PDF.
    const text = canExtractText(upload.name) ? await extract(upload.name, bytes).catch(() => null) : null;
    const method = text?.replace(/\u0000/g, '').trim();
    return { fileId, text: method && method.length <= MAX_BODY ? method : null };
  } catch (error) {
    if (error instanceof StorageFullError || error instanceof FileRejectedError) return { error: error.message };
    throw error;
  }
}

export async function createProtocolAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const parsed = protocolSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  // The protocol as the lab already has it: a Word or PDF file, uploaded here.
  const uploaded = await storeProtocolUpload(session, formData);
  if ('error' in uploaded) return uploaded;
  const fileId = parsed.data.fileId ?? uploaded.fileId;
  let protocolId: string;
  try {
    protocolId = await q.createProtocol(session, {
      name: parsed.data.name,
      description: parsed.data.description,
      projectId: parsed.data.projectId,
      body: parsed.data.body ?? uploaded.text ?? null,
      fileId,
    });
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError || error instanceof q.PrivateProtocolFileError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath('/protocols');
  redirect(`/protocols/${protocolId}`);
}

export async function addProtocolVersionAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const protocolId = String(formData.get('protocolId') ?? '');
  const parsed = protocolVersionSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  // A new file uploaded here wins over one picked from the list.
  const uploaded = await storeProtocolUpload(session, formData);
  if ('error' in uploaded) return uploaded;
  const fileId = uploaded.fileId ?? parsed.data.fileId;

  // A revised file with the method left as it was: the file is the new
  // method, so its words replace the old ones. Edited text always wins.
  let body = parsed.data.body;
  let fromFile = false;
  if (uploaded.text) {
    const latest = await guard(() => q.getProtocolWithVersions(session, protocolId));
    const previous = 'versions' in latest ? (latest.versions[0]?.body ?? '') : '';
    if (!body || body.trim() === previous.trim()) {
      body = uploaded.text;
      fromFile = true;
    }
  }

  const version = await guard(() =>
    q.addProtocolVersion(session, protocolId, {
      body,
      changeNote: parsed.data.changeNote,
      fileId,
    }),
  ).catch((error) => {
    if (error instanceof q.PrivateProtocolFileError) return { error: error.message };
    throw error;
  });
  if (typeof version !== 'number') return version;
  revalidatePath(`/protocols/${protocolId}`);
  // Not a redirect: this form lives on the page it would redirect to, and a
  // redirect to the current page leaves the form with no state, which threw
  // in the browser after the version had already saved. People then saved
  // it again, and again.
  return {
    ok: true,
    message: fromFile
      ? `Saved as v${version}. The method now reads from the file. See what changed in the history below.`
      : `Saved as v${version}.`,
  };
}

/* ── deletions ──────────────────────────────────────────────────────────── */

export async function deleteSampleAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  try {
    await q.deleteSample(session, String(formData.get('sampleId') ?? ''));
  } catch (error) {
    // A sample still recorded against a run is refused, not force-removed.
    if (error instanceof InUseError || error instanceof NotFoundInWorkspaceError) {
      redirect(`/samples/${String(formData.get('sampleId') ?? '')}?error=in-use`);
    }
    throw error;
  }
  revalidatePath('/samples');
  redirect('/samples');
}

export async function deleteFileAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  if (await blockedReason(session)) return;
  const experimentId = String(formData.get('experimentId') ?? '');
  const row = await guard(() => q.deleteFile(session, String(formData.get('fileId') ?? ''))).catch((error) => {
    if (error instanceof InUseError) redirect('/files?kept=protocol');
    throw error;
  });
  if (row && typeof row === 'object' && 'storageKey' in row && row.storageKey) {
    await removeFile(row.storageKey);
  }
  revalidatePath('/files');
  if (experimentId) revalidatePath(`/experiments/${experimentId}`);
}

/* ── filing: projects, protocols and runs ───────────────────────────────── */

/**
 * Files an existing lab file under a project folder, a protocol or a run.
 * The target arrives as "project:<id>", "protocol:<id>" or "experiment:<id>".
 */
export async function fileUnderAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const fileId = String(formData.get('fileId') ?? '');
  const [kind, id] = String(formData.get('target') ?? '').split(':');
  const folder = String(formData.get('folder') ?? '').trim() || null;
  if (!id) return { error: 'Choose where it goes.' };
  try {
    if (kind === 'project') await q.addFileToProject(session, id, fileId, folder);
    else if (kind === 'protocol') await q.addFileToProtocol(session, id, fileId);
    else if (kind === 'experiment') await q.addFileToExperiment(session, id, fileId);
    else return { error: 'Choose where it goes.' };
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError || error instanceof q.PrivateFileError) return { error: error.message };
    throw error;
  }
  revalidatePath('/files');
  revalidatePath(kind === 'experiment' ? `/experiments/${id}` : kind === 'protocol' ? `/protocols/${id}` : `/projects/${id}`);
  return { ok: true, message: 'Filed.' };
}

export async function removeProjectFileAction(formData: FormData) {
  const session = await requireSession();
  const projectId = String(formData.get('projectId') ?? '');
  await guard(() => q.removeFileFromProject(session, projectId, String(formData.get('fileId') ?? '')));
  revalidatePath(`/projects/${projectId}`);
}

export async function removeProtocolFileAction(formData: FormData) {
  const session = await requireSession();
  const protocolId = String(formData.get('protocolId') ?? '');
  await guard(() => q.removeFileFromProtocol(session, protocolId, String(formData.get('fileId') ?? '')));
  revalidatePath(`/protocols/${protocolId}`);
}
