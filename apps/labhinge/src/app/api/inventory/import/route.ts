import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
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
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const blocked = await blockedReason(session);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 402 });

  const limit = await rateLimit(`materials:${session.userId}`, { limit: 10, windowMs: 3_600_000 });
  if (!limit.ok) {
    return NextResponse.json({ error: `That is a lot of imports in an hour. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` }, { status: 429 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Choose a file to import.' }, { status: 400 });
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!(MATERIAL_FILE_TYPES as readonly string[]).includes(ext)) {
    return NextResponse.json({ error: 'Use a PDF, Word document, Excel sheet, CSV or text file.' }, { status: 415 });
  }
  const cap = Math.min(maxBytesFor(file.name), MAX_BYTES);
  if (file.size > cap) {
    return NextResponse.json({ error: `${file.name} is too large. The limit is ${Math.floor(cap / (1024 * 1024))} MB.` }, { status: 413 });
  }

  const access = await aiAccess(session);
  if (isRefusal(access)) return NextResponse.json({ error: access.error }, { status: access.status });

  let read;
  try {
    read = await readMaterials({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }, access.apiKey);
    await countAiUse(session, 'materials', access);
  } catch (error) {
    if (error instanceof AiNotConfiguredError) return NextResponse.json({ error: error.message }, { status: 503 });
    const message = error instanceof AiRequestError || error instanceof Error ? error.message : 'The file could not be read.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
  if (read.items.length === 0) {
    return NextResponse.json({
      error: `No materials were found in ${file.name}.${read.unreadable ? ` ${read.unreadable}` : ''}`,
    }, { status: 422 });
  }

  const result = await importMaterials(session, read.items, file.name);
  revalidatePath('/inventory');
  return NextResponse.json({ ...result, found: read.items.length, unreadable: read.unreadable });
}
