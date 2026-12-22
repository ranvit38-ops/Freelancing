import { z } from 'zod';
import { callModel } from './client';
import { extract } from './file-text';

/**
 * Reading a lab's materials list (a freezer map, an inventory spreadsheet, a
 * supplier order, a PDF of how they organise reagents) into inventory items.
 * Copies what is written; never invents a lot, amount or date.
 */

export type MaterialRow = {
  name: string;
  category: string | null;
  supplier: string | null;
  catalogNumber: string | null;
  unit: string;
  storage: string | null;
  lotCode: string | null;
  quantity: string | null;
  expiresOn: string | null;
  notes: string | null;
};

const text = (description: string) => ({ type: 'string', description });

export const MATERIALS_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: 'Every distinct material, reagent, consumable or piece of kit listed. Empty if the document lists none.',
      items: {
        type: 'object',
        properties: {
          name: text('The item, as written.'),
          category: text('e.g. antibody, buffer, consumable, chemical, kit; empty if not clear.'),
          supplier: text('Vendor or maker, or empty.'),
          catalogNumber: text('Catalogue or product number, or empty.'),
          unit: text('Unit the amount is counted in (mL, g, box, vial), or empty.'),
          storage: text('Where it is kept: freezer, shelf, room, box and position, as written; or empty.'),
          lotCode: text('Lot or batch number, or empty.'),
          quantity: text('Amount on hand as a plain number, or empty.'),
          expiresOn: text('Expiry as YYYY-MM-DD, only if a full date is written; else empty.'),
          notes: text('Anything else written about it (hazards, owner, opened date), or empty.'),
        },
        required: ['name', 'category', 'supplier', 'catalogNumber', 'unit', 'storage', 'lotCode', 'quantity', 'expiresOn', 'notes'],
        additionalProperties: false,
      },
    },
    unreadable: text('Parts that could not be read with confidence, in one sentence, or empty.'),
  },
  required: ['items', 'unreadable'],
  additionalProperties: false,
} as const;

const SYSTEM = `You turn a research lab's materials document into inventory records: a freezer or shelf map, an inventory spreadsheet, an order list, or a write-up of how the lab organises its reagents and supplies.
- One record per distinct item. The same item in two lots is one name with each lot as its own record.
- Copy names, numbers and places exactly as written. Never add a supplier, catalogue number, lot, amount, unit or date that is not written: leave it empty. A wrong lot number in an inventory is worse than a blank one.
- Storage is where the item physically is, in the document's own words (e.g. "-80 freezer B, rack 2, box 4").
- Ignore headings, page numbers, instructions and anything that is not an item.
- If part of the document cannot be read, leave those items out and say so in unreadable.`;

const shape = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      category: z.string(),
      supplier: z.string(),
      catalogNumber: z.string(),
      unit: z.string(),
      storage: z.string(),
      lotCode: z.string(),
      quantity: z.string(),
      expiresOn: z.string(),
      notes: z.string(),
    }),
  ),
  unreadable: z.string().default(''),
});

const MAX_ITEMS = 300;

/** The model's rows, made safe to save: trimmed, capped, deduplicated, bad numbers and dates dropped. */
export function cleanMaterials(raw: unknown): { items: MaterialRow[]; unreadable: string } {
  const parsed = shape.safeParse(raw);
  if (!parsed.success) return { items: [], unreadable: '' };
  const cut = (v: string, n: number) => {
    const t = v.replace(/\s+/g, ' ').trim().slice(0, n);
    return t ? t : null;
  };
  const seen = new Set<string>();
  const items: MaterialRow[] = [];
  for (const r of parsed.data.items) {
    const name = cut(r.name, 200);
    if (!name) continue;
    const lotCode = cut(r.lotCode, 120);
    const key = `${name.toLowerCase()}|${(r.catalogNumber || '').trim().toLowerCase()}|${(lotCode ?? '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const qty = r.quantity.replace(/,/g, '').trim();
    items.push({
      name,
      category: cut(r.category, 80),
      supplier: cut(r.supplier, 120),
      catalogNumber: cut(r.catalogNumber, 80),
      unit: cut(r.unit, 24) ?? 'unit',
      storage: cut(r.storage, 120),
      lotCode,
      quantity: /^\d+(\.\d{1,3})?$/.test(qty) && Number(qty) < 1e9 ? qty : null,
      expiresOn: /^\d{4}-\d{2}-\d{2}$/.test(r.expiresOn.trim()) && !Number.isNaN(Date.parse(r.expiresOn.trim())) ? r.expiresOn.trim() : null,
      notes: cut(r.notes, 2000),
    });
    if (items.length >= MAX_ITEMS) break;
  }
  return { items, unreadable: parsed.data.unreadable.trim().slice(0, 300) };
}

export const MATERIAL_FILE_TYPES = ['pdf', 'csv', 'tsv', 'txt', 'xlsx', 'docx'] as const;

export async function readMaterials(
  file: { name: string; bytes: Buffer },
  apiKey?: string,
): Promise<{ items: MaterialRow[]; unreadable: string; model: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isPdf = ext === 'pdf';
  const body = isPdf ? null : await extract(file.name, file.bytes);
  if (!isPdf && !body?.trim()) throw new Error('No text could be read from that file.');
  const { text: answer, model } = await callModel({
    system: SYSTEM,
    prompt: isPdf
      ? `The attached PDF is "${file.name}". List its materials.`
      : `The document "${file.name}" follows. List its materials.\n\n<document>\n${body!.slice(0, 60_000)}\n</document>`,
    documents: isPdf ? [{ mediaType: 'application/pdf', data: file.bytes.toString('base64') }] : undefined,
    schema: MATERIALS_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: 16000,
    apiKey,
  });
  let json: unknown = null;
  try {
    json = JSON.parse(answer);
  } catch {
    json = null;
  }
  return { ...cleanMaterials(json), model };
}
