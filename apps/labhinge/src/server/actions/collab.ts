'use server';

import { revalidatePath } from 'next/cache';
import { InvalidLinkError, parseLink } from '@/lib/links';
import { PubMedError, searchPubMed, type Article, fetchAbstracts } from '@/lib/pubmed';
import { requireSession } from '../authz';
import { attachStoredFile } from '../uploads';
import { experimentCode } from '@/lib/display';
import { NotFoundInWorkspaceError } from '../not-found';
import { blockedReason, featureNotIncluded, hasFeature } from '../paywall';
import * as q from '../queries';
import { MAX_MESSAGE, MESSAGE_TOO_LONG } from '@/lib/validation';
import type { ActionState } from './types';

export type LiteratureState = {
  error?: string;
  query?: string;
  articles?: Article[];
};

/* ── discussion ─────────────────────────────────────────────────────────── */

export async function postMessageAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  if (!(await hasFeature(session, 'discussion'))) return { error: featureNotIncluded('Discussion') };
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const body = String(formData.get('body') ?? '').trim();
  if (body === '') return { error: 'Type a message first.' };
  if (body.length > MAX_MESSAGE) return { error: MESSAGE_TOO_LONG };

  const experimentId = String(formData.get('experimentId') ?? '') || undefined;
  const projectId = String(formData.get('projectId') ?? '') || undefined;
  const taskId = String(formData.get('taskId') ?? '') || undefined;
  const workspace = formData.get('workspace') === '1';
  const parentId = String(formData.get('parentId') ?? '') || null;
  const fileId = String(formData.get('fileId') ?? '') || null;

  await q.postMessage(session, {
    experimentId,
    projectId,
    taskId,
    workspace,
    parentId,
    body,
    fileId,
  });
  revalidatePath(
    experimentId
      ? `/experiments/${experimentId}`
      : projectId
        ? `/projects/${projectId}/discussion`
        : taskId
          ? `/tasks/${taskId}`
          : '/team',
  );
  // Project channels and the lab channel are both read from Chat now.
  if (!experimentId && !taskId) revalidatePath('/chat');
  revalidatePath('/dashboard');
  return { ok: true };
}

export async function deleteMessageAction(formData: FormData) {
  const session = await requireSession();
  try {
    await q.deleteMessage(session, String(formData.get('messageId') ?? ''));
  } catch (error) {
    // Deleting someone else's message simply does nothing.
    if (!(error instanceof NotFoundInWorkspaceError)) throw error;
  }
  const returnTo = String(formData.get('returnTo') ?? '');
  revalidatePath(/^\/(?![/\\])[\w\-./?=&%]*$/.test(returnTo) ? returnTo : '/dashboard');
}

/* ── link attachments ───────────────────────────────────────────────────── */

export async function attachLinkAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };

  const experimentId = String(formData.get('experimentId') ?? '');
  const raw = String(formData.get('url') ?? '');
  const label = String(formData.get('label') ?? '').trim();

  let info;
  try {
    info = parseLink(raw);
  } catch (error) {
    if (error instanceof InvalidLinkError) return { fieldErrors: { url: error.message } };
    throw error;
  }

  try {
    // Check the experiment first: recording a link then failing to attach it
    // would leave a row nothing points at.
    await q.getExperiment(session, experimentId);
    const fileId = await q.recordLink(session, {
      filename: label || info.suggestedName,
      sourceUrl: info.url,
      provider: info.provider,
    });
    await q.attachFileToExperiment(session, experimentId, fileId);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: error.message };
    throw error;
  }

  revalidatePath(`/experiments/${experimentId}`);
  return { ok: true, message: 'Link attached.' };
}

/* ── literature ─────────────────────────────────────────────────────────── */

export async function searchLiteratureAction(
  _prev: LiteratureState,
  formData: FormData,
): Promise<LiteratureState> {
  await requireSession();
  const query = String(formData.get('query') ?? '').trim();
  if (query.length < 3) return { error: 'Enter at least three characters.', query };

  try {
    return { query, articles: await searchPubMed(query, { limit: 10 }) };
  } catch (error) {
    if (error instanceof PubMedError) return { query, error: error.message };
    return {
      query,
      error: 'Could not reach PubMed. Nothing was returned, and no citations are invented when it is unavailable.',
    };
  }
}

export async function saveLiteratureAction(formData: FormData) {
  const session = await requireSession();
  const projectId = String(formData.get('projectId') ?? '');
  const pmid = String(formData.get('pmid') ?? '');

  // Pull the abstract while saving, so LabBot is later given what the paper
  // says rather than only its title. NCBI being unreachable must not lose the
  // citation, so a failure here is silent and the reference is saved anyway.
  let abstract: string | null = null;
  try {
    abstract = (await fetchAbstracts([pmid])).get(pmid) ?? null;
  } catch {
    abstract = null;
  }

  await q.saveLiterature(session, projectId, {
    pmid,
    title: String(formData.get('title') ?? ''),
    journal: String(formData.get('journal') ?? '') || null,
    year: String(formData.get('year') ?? '') || null,
    authors: String(formData.get('authors') ?? '') || null,
    abstract,
  });
  revalidatePath(`/projects/${projectId}/literature`);
}

export async function removeLiteratureAction(formData: FormData) {
  const session = await requireSession();
  await q.removeLiterature(session, String(formData.get('refId') ?? ''));
  revalidatePath(`/projects/${String(formData.get('projectId') ?? '')}/literature`);
}

/**
 * Keeps a chat message with the run it is about: saved as a dated note on the
 * experiment, credited to whoever wrote it. A file shared in a lab channel
 * comes along; one from a direct message does not, because attaching it
 * would show the whole lab something only the people in that conversation
 * could see.
 */
export async function saveMessageToRecordAction(
  messageId: string,
  experimentId: string,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { ok: false, error: blocked };
  try {
    const m = await q.getMessageForRecord(session, messageId);
    const experiment = await q.getExperiment(session, experimentId);
    const where = m.dmKey ? 'a direct message' : m.projectName ? `the ${m.projectName} channel` : 'the #lab channel';
    const day = new Date(m.createdAt).toISOString().slice(0, 10);
    await q.addNote(session, experiment.id, `${m.body}\n\n(From ${where}: ${m.authorName ?? 'a former member'}, ${day})`);
    if (m.fileId && !m.dmKey) await attachStoredFile(session, experiment.id, m.fileId).catch(() => undefined);
    revalidatePath(`/experiments/${experiment.id}`);
    return { ok: true, message: `Saved to ${experimentCode(experiment.number)}.` };
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { ok: false, error: 'That message or experiment is not available.' };
    throw error;
  }
}
