import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { NotFoundInWorkspaceError } from '@/server/authz';
import { blockedReason } from '@/server/paywall';
import * as q from '@/server/queries';
import { UploadRejected, storeExperimentFile } from '@/server/uploads';

export const runtime = 'nodejs';

/** Attaches an upload to an experiment, parsing it as a dataset when we can. */
async function post(request: Request, props: { params: Promise<{ experimentId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');

  const blocked = await blockedReason(session, 'upload');
  if (blocked) return apiError(402, blocked);

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return apiError(400, 'Choose a file to upload.');
  }

  try {
    // Confirms the experiment belongs to the caller's workspace before writing.
    await q.getExperiment(session, params.experimentId);
    const stored = await storeExperimentFile(session, params.experimentId, file);

    revalidatePath(`/experiments/${params.experimentId}`);
    return NextResponse.json(stored);
  } catch (error) {
    if (error instanceof UploadRejected) {
      return apiError(error.status, error.message, {
        hint:
          error.status === 507
            ? 'Delete files the lab no longer needs, or ask whoever runs the site to add storage.'
            : error.status === 415
              ? 'Send a common format such as PDF, CSV, XLSX or PNG, and check that its contents match its extension.'
              : undefined,
      });
    }
    if (error instanceof NotFoundInWorkspaceError) {
      return apiError(404, error.message);
    }
    throw error;
  }
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
