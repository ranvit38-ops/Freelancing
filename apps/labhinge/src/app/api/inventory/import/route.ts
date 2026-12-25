import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { getSession } from '@/server/auth';
import { blockedReason } from '@/server/paywall';
import { aiAccess, countAiUse, isRefusal } from '@/server/ai/access';
import { AiNotConfiguredError, AiRequestError } from '@/server/ai/client';
import { MATERIAL_FILE_TYPES, readMaterials } from '@/server/ai/materials';
import { importMaterials } from '@/server/queries';
import { maxBytesFor } from '@/server/storage';
import { rateLimit } from '@/server/limits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Whatever the host allows, and never past what the model reads in one go. */
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Drop in a materials document (a freezer map, an inventory sheet, a PDF of how
 * the lab organises its reagents) and its items land in Materials. One AI
 * request per document, counted against the lab's allowance like any other.
 */
async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Not authenticated');
  const blocked = await blockedReason(session);
  if (blocked) return apiError(402, blocked);

  const limit = await rateLimit(`materials:${session.userId}`, { limit: 10, windowMs: 3_600_000 });
  if (!limit.ok) {
    return apiError(429, `That is a lot of imports in an hour. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.`, { retryAfterSec: limit.retryAfterSec });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return apiError(400, 'Choose a file to import.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(MATERIAL_FILE_TYPES as readonly string[]).includes(ext)) {
    return apiError(415, 'Use a PDF, Word document, Excel sheet, CSV or text file.');
  }
  const cap = Math.min(maxBytesFor(file.name), MAX_BYTES);
  if (file.size > cap) {
    return apiError(413, `${file.name} is too large. The limit is ${Math.floor(cap / (1024 * 1024))} MB.`);
  }

  const access = await aiAccess(session);
  if (isRefusal(access)) return apiError(access.status, access.error);

  let read;
  try {
    read = await readMaterials({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }, access.apiKey);
    await countAiUse(session, 'materials', access);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) return apiError(503, error.message);
    const message = error instanceof AiRequestError || error instanceof Error ? error.message : 'The file could not be read.';
    return apiError(502, message);
  }
  if (read.items.length === 0) {
    return apiError(422, `No materials were found in ${file.name}.${read.unreadable ? ` ${read.unreadable}` : ''}`);
  }

  const result = await importMaterials(session, read.items, file.name);
  revalidatePath('/inventory');
  return NextResponse.json({ ...result, found: read.items.length, unreadable: read.unreadable });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
