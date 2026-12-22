'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { UnsupportedFormatError, parseDelimitedText, parseGrid } from '@/lib/dataset';
import { MAX_GRID_CELLS } from '@/lib/table-grid';
import { requireSession, NotFoundInWorkspaceError } from '../authz';
import { blockedReason } from '../paywall';
import * as q from '../queries';
import type { ActionState } from './types';

/** About a 5,000-row table pasted from a spreadsheet; a bigger one is a file. */
const MAX_PASTE = 1_000_000;

/**
 * A table pasted straight from Excel or Sheets becomes a dataset on the run,
 * with no file to save and upload first. It opens on the dataset page, where
 * the checks and next step are.
 */
export async function pasteDatasetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const experimentId = String(formData.get('experimentId') ?? '');
  const text = String(formData.get('table') ?? '');
  const name = String(formData.get('name') ?? '').trim().slice(0, 200);
  if (!text.trim()) return { fieldErrors: { table: 'Paste a table, header row first.' } };
  if (text.length > MAX_PASTE) return { fieldErrors: { table: 'That is too big to paste. Upload it as a CSV file instead.' } };

  let table;
  try {
    table = parseDelimitedText(text.trim());
  } catch (error) {
    if (error instanceof UnsupportedFormatError) return { fieldErrors: { table: error.message } };
    throw error;
  }
  if (table.columns.length < 2 || table.rows.length < 1) {
    return { fieldErrors: { table: 'Could not find a header row and at least one data row. Copy the cells straight from Excel or Sheets.' } };
  }

  let datasetId: string;
  try {
    datasetId = await q.createDataset(session, experimentId, {
      name: name || `Pasted table, ${new Date().toISOString().slice(0, 10)}`,
      fileId: null,
      rows: table.rows,
      columns: table.columns,
    });
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: 'That experiment is not in this lab any more.' };
    throw error;
  }
  revalidatePath(`/experiments/${experimentId}`);
  redirect(`/datasets/${datasetId}`);
}

const gridSchema = z
  .array(z.array(z.string().max(2000)).max(MAX_GRID_CELLS))
  .max(MAX_GRID_CELLS)
  .refine((g) => g.reduce((n, r) => n + r.length, 0) <= MAX_GRID_CELLS);

/**
 * Saves the editable table: a new one, or changes to one typed or pasted here.
 * An uploaded file is the original measurement, so editing its table saves a
 * separate copy and the original stays as it was.
 */
export async function saveTableAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const experimentId = String(formData.get('experimentId') ?? '');
  const datasetId = String(formData.get('datasetId') ?? '');
  const name = String(formData.get('name') ?? '').trim().slice(0, 200);

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get('grid') ?? ''));
  } catch {
    raw = null;
  }
  const grid = gridSchema.safeParse(raw);
  if (!grid.success) return { fieldErrors: { grid: 'That table is too big to save here. Upload it as a file instead.' } };
  const table = parseGrid(grid.data);
  if (table.columns.length < 1 || table.rows.length < 1) {
    return { fieldErrors: { grid: 'Name at least one column and fill in at least one row.' } };
  }

  let savedId: string;
  let runId = experimentId;
  try {
    const current = datasetId ? (await q.getDataset(session, datasetId)).dataset : null;
    if (current && !current.fileId) {
      const saved = await q.updateDataset(session, datasetId, {
        name: name || current.name,
        version: String(formData.get('version') ?? ''),
        ...table,
      });
      if (!saved) {
        return { error: 'Someone else changed this table while you were editing. Copy your changes, reload the page, and make them again.' };
      }
      savedId = datasetId;
      runId = current.experimentId;
    } else {
      runId = current?.experimentId ?? experimentId;
      savedId = await q.createDataset(session, runId, {
        name: current && (!name || name === current.name) ? `${current.name} (edited copy)`.slice(0, 200) : name || `Table, ${new Date().toISOString().slice(0, 10)}`,
        fileId: null,
        rows: table.rows,
        columns: table.columns,
      });
    }
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: 'That experiment is not in this lab any more.' };
    throw error;
  }
  revalidatePath(`/experiments/${runId}`);
  revalidatePath(`/datasets/${savedId}`);
  redirect(`/datasets/${savedId}`);
}
