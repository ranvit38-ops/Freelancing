import { z } from 'zod';

/*
 * Schemas intentionally strip unknown keys rather than rejecting them: a form
 * submission also carries routing fields the action reads itself (projectId,
 * experimentId) and Next's own internals. Each action picks the fields it
 * writes explicitly, so nothing unvalidated reaches the database.
 */

/** The most one long text (a method, a note, a document) can hold. */
export const MAX_BODY = 200_000;

export const MAX_MESSAGE = 10_000;
export const MESSAGE_TOO_LONG = 'Not sent: a message holds 10,000 characters at most. Send it as a file or a document instead.';

const tooLong = (max: number) => `Keep this under ${max.toLocaleString('en-US')} characters`;
const trimmed = (max: number) => z.string().trim().max(max, tooLong(max));
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, tooLong(max))
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null);

/**
 * One definition of a valid address, used by every form that takes one.
 *
 * The forms that reached for `includes('@')` accepted "a@" and "@b", which
 * gets stored, gets an invitation posted to it, and bounces. Zod's check is
 * not RFC-complete and cannot be — only sending mail proves an address — but
 * it rejects everything a person plausibly typos.
 */
export const emailSchema = z.string().trim().email('Enter a valid email address');

export function isValidEmail(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

export const signupSchema = z
  .object({
    name: trimmed(120).min(1, 'Your name is required'),
    email: emailSchema,
    password: z.string().min(10, 'Use at least 10 characters'),
    /** Only when starting a lab. Someone joining one by invitation has none. */
    workspaceName: trimmed(120).optional(),
    institution: optionalText(160),
    /** The tick box: a new account agrees to the Terms and Privacy statement. */
    agreeTerms: z.literal('on', { error: 'Tick the box to agree to the Terms and Privacy statement' }),
  });

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password'),
  });

export const projectSchema = z
  .object({
    name: trimmed(160).min(1, 'Give the project a name'),
    description: optionalText(4000),
    researchQuestion: optionalText(2000),
    status: z.enum(['planning', 'active', 'on_hold', 'completed', 'archived']).default('active'),
    tags: z
      .string()
      .trim()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
      ),
  });

/**
 * Only the title is required. The whole point of the create screen is that a
 * researcher can capture an experiment in seconds and fill in the rest later -
 * the completeness check (lib/completeness.ts) is what nags them, not the form.
 */
export const experimentSchema = z
  .object({
    title: trimmed(200).min(1, 'Give the experiment a name'),
    performedOn: z
      .string()
      .trim()
      .default('')
      .refine((v) => v === '' || !Number.isNaN(Date.parse(v)), 'Enter a valid date')
      .transform((v) => (v === '' ? null : new Date(v))),
    objective: optionalText(4000),
    hypothesis: optionalText(4000),
    dataLocation: optionalText(1000),
    status: z
      .enum(['planned', 'in_progress', 'completed', 'repeated', 'needs_investigation'])
      .default('planned'),
    protocolVersionId: z.string().uuid().nullable().catch(null).default(null),
    protocolNotes: optionalText(4000),
    repeatsExperimentId: z.string().uuid().nullable().catch(null).default(null),
    notes: optionalText(MAX_BODY),
    summary: optionalText(4000),
    observations: optionalText(8000),
    conclusion: optionalText(4000),
    nextSteps: optionalText(4000),
    /** Parallel arrays straight from the repeatable condition rows. */
    conditionName: z.array(z.string()).default([]),
    conditionValue: z.array(z.string()).default([]),
    conditionUnit: z.array(z.string()).default([]),
    /** Comma/newline separated sample codes; created on demand. */
    sampleCodes: z.string().trim().default(''),
  });

export const sampleSchema = z
  .object({
    code: trimmed(64).min(1, 'A sample needs an ID'),
    description: optionalText(2000),
    notes: optionalText(4000),
    projectId: z.string().uuid().nullable().catch(null).default(null),
    parentSampleId: z.string().uuid().nullable().catch(null).default(null),
  });

export const protocolSchema = z
  .object({
    name: trimmed(160).min(1, 'Give the protocol a name'),
    description: optionalText(2000),
    projectId: z.string().uuid().nullable().catch(null).default(null),
    body: optionalText(MAX_BODY),
    changeNote: optionalText(2000),
    /** An uploaded PDF or Word file that is the protocol itself. */
    fileId: z.string().uuid().nullable().catch(null).default(null),
  });

export const protocolVersionSchema = z
  .object({
    body: optionalText(MAX_BODY),
    changeNote: trimmed(2000).min(1, 'Describe what changed in this version'),
    fileId: z.string().uuid().nullable().catch(null).default(null),
  });

export type ExperimentInput = z.infer<typeof experimentSchema>;
export type ProjectInput = z.infer<typeof projectSchema>;

/** Splits pasted sample codes on commas, whitespace or newlines. */
/** A header cell someone pasted along with the IDs: "Sample ID", "ID", "Code" … */
const SAMPLE_HEADER = /^(sample\s*(id|code|name|no\.?|number)?|id|code)s?$/i;

/**
 * Sample IDs from whatever was pasted: a list, or rows straight from Excel.
 * When the paste has tabs it is a spreadsheet, so only the first column is
 * an ID; the other columns are measurements and are not turned into samples.
 * A header row on top is dropped.
 */
export function parseSampleCodes(raw: string): string[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 0 && SAMPLE_HEADER.test(lines[0]!.split('\t')[0]!.trim())) lines.shift();
  const cells = raw.includes('\t')
    ? lines.map((l) => l.split('\t')[0]!.trim())
    : lines.flatMap((l) => l.split(/[\s,;]+/));
  return Array.from(new Set(cells.map((s) => s.trim()).filter(Boolean))).slice(0, 200);
}

/** Zips the repeatable condition rows, dropping rows the user left blank. */
export function zipConditions(input: {
  conditionName: string[];
  conditionValue: string[];
  conditionUnit: string[];
}): { name: string; value: string; unit: string | null }[] {
  return input.conditionName
    .map((name, i) => ({
      name: name.trim(),
      value: (input.conditionValue[i] ?? '').trim(),
      unit: (input.conditionUnit[i] ?? '').trim() || null,
    }))
    .filter((c) => c.name !== '' && c.value !== '')
    .slice(0, 100);
}

/* ── inventory ──────────────────────────────────────────────────────────── */

const decimal = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .default(null)
  .refine(
    (v) => v === null || /^\d+(\.\d{1,3})?$/.test(v),
    'Enter a number, for example 12 or 0.5.',
  );

const isoDate = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .default(null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use the date picker.');

export const inventoryItemSchema = z.object({
  name: trimmed(200).min(1, 'Give the item a name.'),
  category: optionalText(80),
  supplier: optionalText(120),
  catalogNumber: optionalText(80),
  unit: trimmed(24)
    .transform((v) => (v === '' ? 'unit' : v))
    .default('unit'),
  reorderAt: decimal,
  storage: optionalText(120),
  notes: optionalText(2000),
});

export const inventoryLotSchema = z.object({
  lotCode: trimmed(120).min(1, 'Enter the lot or batch number.'),
  quantity: decimal,
  receivedOn: isoDate,
  expiresOn: isoDate,
  openedOn: isoDate,
});

export const lotUseSchema = z.object({
  experimentId: z.string().uuid(),
  lotId: z.string().uuid('Choose a lot.'),
  quantity: decimal,
});
