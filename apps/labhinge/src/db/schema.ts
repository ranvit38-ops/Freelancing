import {
  boolean,
  date,
  numeric,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/* ── shared column helpers ──────────────────────────────────────────────── */

const id = () => uuid('id').primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ── enums ──────────────────────────────────────────────────────────────── */

export const workspaceRole = pgEnum('workspace_role', ['owner', 'admin', 'member']);

export const projectStatus = pgEnum('project_status', [
  'planning',
  'active',
  'on_hold',
  'completed',
  'archived',
]);

/** Deliberately short. Researchers will not maintain a 12-state machine. */
export const experimentStatus = pgEnum('experiment_status', [
  'planned',
  'in_progress',
  'completed',
  'repeated',
  'needs_investigation',
]);

export const aiKind = pgEnum('ai_kind', [
  'experiment_analysis',
  'project_answer',
  'research_memory',
  'research_update',
]);

export const updateStatus = pgEnum('research_update_status', ['draft', 'final']);

export const subscriptionStatus = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'none',
]);

/* ── identity ───────────────────────────────────────────────────────────── */

export const users = pgTable(
  'users',
  {
    id: id(),
    /** Stored normalised (trimmed, lowercased), see lib/normalise.ts. */
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    /** When the person proved they own this address; null until then. See 0022. */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    /** The Terms and Privacy version they agreed to, and when. See migration 0026. */
    termsVersion: text('terms_version'),
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
    /** Email pace for notifications: 'hourly', 'daily' or 'off'. See 0027. */
    notifyEmail: text('notify_email').notNull().default('hourly'),
    /** Comma-separated notification kinds that may be emailed. */
    notifyKinds: text('notify_kinds').notNull().default('task,message,mention,reply,comment'),
    notifyEmailedAt: timestamp('notify_emailed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ emailIdx: uniqueIndex('users_email_key').on(t.email) }),
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    /** SHA-256 of the cookie token, the raw token is never stored. */
    tokenHash: text('token_hash').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => ({
    tokenIdx: uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    userIdx: index('sessions_user_id_idx').on(t.userId),
  }),
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: id(),
    tokenHash: text('token_hash').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => ({ tokenIdx: uniqueIndex('password_reset_token_hash_key').on(t.tokenHash) }),
);

/* ── tenancy ────────────────────────────────────────────────────────────── */

export const workspaces = pgTable(
  'workspaces',
  {
    id: id(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    institution: text('institution'),
    /**
     * The shareable join link's code, or null when the lab has not turned one
     * on. Stored in the clear on purpose: it has to be readable off the screen
     * to be pasteable. See migration 0012.
     */
    joinCode: text('join_code'),
    /** The lab's own Anthropic key, AES-256-GCM encrypted. See lib/secret-box. */
    anthropicKeyEnc: text('anthropic_key_enc'),
    /** Its last four characters, the only part ever shown. */
    anthropicKeyHint: text('anthropic_key_hint'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ slugIdx: uniqueIndex('workspaces_slug_key').on(t.slug) }),
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRole('role').notNull().default('member'),
    calendarToken: text('calendar_token'),
    createdAt: createdAt(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.workspaceId, t.userId] }),
    userIdx: index('workspace_members_user_id_idx').on(t.userId),
  }),
);

/* ── research records ───────────────────────────────────────────────────── */

export const projects = pgTable(
  'projects',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    researchQuestion: text('research_question'),
    status: projectStatus('status').notNull().default('active'),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    /** A worked example seeded on signup; excluded from plan limits. */
    isExample: boolean('is_example').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    wsIdx: index('projects_workspace_id_idx').on(t.workspaceId),
    searchIdx: index('projects_search_idx').on(t.name),
  }),
);

export const protocols = pgTable(
  'protocols',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    description: text('description'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ wsIdx: index('protocols_workspace_id_idx').on(t.workspaceId) }),
);

export const protocolVersions = pgTable(
  'protocol_versions',
  {
    id: id(),
    protocolId: uuid('protocol_id')
      .notNull()
      .references(() => protocols.id, { onDelete: 'cascade' }),
    /** Monotonic per protocol: 1, 2, 3 … rendered as v1, v2, v3. */
    version: integer('version').notNull(),
    /** What changed relative to the previous version, in the author's words. */
    changeNote: text('change_note'),
    body: text('body'),
    fileId: uuid('file_id'),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({
    uniq: uniqueIndex('protocol_versions_protocol_version_key').on(t.protocolId, t.version),
  }),
);

export const experiments = pgTable(
  'experiments',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Human-facing sequence number, unique within the project (001, 002 …). */
    number: integer('number').notNull(),
    title: text('title').notNull(),
    performedOn: timestamp('performed_on', { withTimezone: true, mode: 'date' }),
    researcherId: uuid('researcher_id').references(() => users.id, { onDelete: 'set null' }),
    objective: text('objective'),
    hypothesis: text('hypothesis'),
    /** Where the original data is kept when it is not uploaded (instrument PC, drive, NAS). */
    dataLocation: text('data_location'),
    status: experimentStatus('status').notNull().default('planned'),
    protocolVersionId: uuid('protocol_version_id').references(() => protocolVersions.id, {
      onDelete: 'set null',
    }),
    protocolNotes: text('protocol_notes'),
    /** Set when this run repeats an earlier experiment, drives the timeline. */
    repeatsExperimentId: uuid('repeats_experiment_id'),
    /** Only the people in experiment_members (and owners and admins) see it. See migration 0028. */
    restricted: boolean('restricted').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    projectIdx: index('experiments_project_id_idx').on(t.projectId),
    wsIdx: index('experiments_workspace_id_idx').on(t.workspaceId),
    numberUniq: uniqueIndex('experiments_project_number_key').on(t.projectId, t.number),
  }),
);

/** Who may see a restricted experiment. See migration 0028. */
export const experimentMembers = pgTable(
  'experiment_members',
  {
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.experimentId, t.userId] }) }),
);

export const experimentConditions = pgTable(
  'experiment_conditions',
  {
    id: id(),
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    /** Free-form on purpose: every field has its own variables. */
    name: text('name').notNull(),
    value: text('value').notNull(),
    unit: text('unit'),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => ({ expIdx: index('experiment_conditions_experiment_id_idx').on(t.experimentId) }),
);

export const samples = pgTable(
  'samples',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    description: text('description'),
    parentSampleId: uuid('parent_sample_id'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    codeUniq: uniqueIndex('samples_workspace_code_key').on(t.workspaceId, t.code),
    projectIdx: index('samples_project_id_idx').on(t.projectId),
  }),
);

export const experimentSamples = pgTable(
  'experiment_samples',
  {
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    sampleId: uuid('sample_id')
      .notNull()
      .references(() => samples.id, { onDelete: 'cascade' }),
    role: text('role'),
    createdAt: createdAt(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.experimentId, t.sampleId] }),
    sampleIdx: index('experiment_samples_sample_id_idx').on(t.sampleId),
  }),
);

export const experimentResults = pgTable(
  'experiment_results',
  {
    id: id(),
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    summary: text('summary'),
    observations: text('observations'),
    conclusion: text('conclusion'),
    nextSteps: text('next_steps'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ expUniq: uniqueIndex('experiment_results_experiment_id_key').on(t.experimentId) }),
);

export const experimentNotes = pgTable(
  'experiment_notes',
  {
    id: id(),
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ expIdx: index('experiment_notes_experiment_id_idx').on(t.experimentId) }),
);

/* ── files & data ───────────────────────────────────────────────────────── */

export const files = pgTable(
  'files',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    /** Set for uploads; null for links. Resolved by the storage adapter. */
    storageKey: text('storage_key'),
    /** Set for links; null for uploads. The two are mutually exclusive. */
    sourceUrl: text('source_url'),
    /** "google-drive", "dropbox", "web" … derived from the URL host. */
    provider: text('provider'),
    uploadedById: uuid('uploaded_by_id').references(() => users.id, { onDelete: 'set null' }),
    /** Visible only to its uploader. See migration 0014. */
    private: boolean('private').notNull().default(false),
    /** Written and edited inside Labhinge rather than uploaded. See migration 0018. */
    isDocument: boolean('is_document').notNull().default(false),
    /** The Google Sheet this copy came from, so it can be refreshed. See migration 0024. */
    driveFileId: text('drive_file_id'),
    driveSyncedAt: timestamp('drive_synced_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
    updatedById: uuid('updated_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({ wsIdx: index('files_workspace_id_idx').on(t.workspaceId) }),
);

export const experimentFiles = pgTable(
  'experiment_files',
  {
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.experimentId, t.fileId] }) }),
);

/** A file filed in a project's folder (raw data, code, pictures …). See migration 0021. */
export const projectFiles = pgTable(
  'project_files',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    folder: text('folder'),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.projectId, t.fileId] }) }),
);

/** Everything that goes with a protocol: photos, settings, manual, blank tables. */
export const protocolFiles = pgTable(
  'protocol_files',
  {
    protocolId: uuid('protocol_id')
      .notNull()
      .references(() => protocols.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.protocolId, t.fileId] }) }),
);

export const datasets = pgTable(
  'datasets',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    fileId: uuid('file_id').references(() => files.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    rowCount: integer('row_count').notNull().default(0),
    /** Parsed rows kept inline; large files stay authoritative on disk. */
    rows: jsonb('rows').$type<Record<string, string>[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ expIdx: index('datasets_experiment_id_idx').on(t.experimentId) }),
);

export const datasetColumns = pgTable(
  'dataset_columns',
  {
    id: id(),
    datasetId: uuid('dataset_id')
      .notNull()
      .references(() => datasets.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    position: integer('position').notNull().default(0),
    isNumeric: boolean('is_numeric').notNull().default(false),
    /** Descriptive statistics only, never an inferred scientific claim. */
    stats: jsonb('stats').$type<{
      count: number;
      missing: number;
      min?: number;
      max?: number;
      mean?: number;
      stdDev?: number;
    } | null>(),
    createdAt: createdAt(),
  },
  (t) => ({ dsIdx: index('dataset_columns_dataset_id_idx').on(t.datasetId) }),
);

/* ── AI output & research updates ───────────────────────────────────────── */

/**
 * Every AI response is persisted with the evidence it was given, so a
 * researcher can audit what the model actually saw. AI output is never
 * written back into the scientific record automatically.
 */
/** One row per AI request, for the monthly allowance. See migration 0023. */
export const aiUsage = pgTable(
  'ai_usage',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    feature: text('feature').notNull(),
    ownKey: boolean('own_key').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => ({ wsIdx: index('ai_usage_workspace_created_idx').on(t.workspaceId, t.createdAt) }),
);

export const aiGenerations = pgTable(
  'ai_generations',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    experimentId: uuid('experiment_id').references(() => experiments.id, { onDelete: 'cascade' }),
    kind: aiKind('kind').notNull(),
    prompt: text('prompt'),
    output: jsonb('output').notNull(),
    evidence: jsonb('evidence').$type<{ type: string; id: string; label: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    model: text('model'),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({ projIdx: index('ai_generations_project_id_idx').on(t.projectId) }),
);

export const researchUpdates = pgTable(
  'research_updates',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    status: updateStatus('status').notNull().default('draft'),
    experimentIds: uuid('experiment_ids').array().notNull().default(sql`'{}'::uuid[]`),
    /** Editable slide content, the researcher owns the final wording. */
    sections: jsonb('sections')
      .$type<{ heading: string; body: string; source: 'record' | 'researcher' | 'ai' }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ projIdx: index('research_updates_project_id_idx').on(t.projectId) }),
);

export type User = typeof users.$inferSelect;
export type Workspace = typeof workspaces.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Experiment = typeof experiments.$inferSelect;
export type ExperimentCondition = typeof experimentConditions.$inferSelect;
export type Sample = typeof samples.$inferSelect;
export type Protocol = typeof protocols.$inferSelect;
export type ProtocolVersion = typeof protocolVersions.$inferSelect;
export type ExperimentResult = typeof experimentResults.$inferSelect;
export type ExperimentNote = typeof experimentNotes.$inferSelect;
export type FileRecord = typeof files.$inferSelect;
export type Dataset = typeof datasets.$inferSelect;
export type DatasetColumn = typeof datasetColumns.$inferSelect;
export type ExperimentStatus = (typeof experimentStatus.enumValues)[number];
export type ProjectStatus = (typeof projectStatus.enumValues)[number];

/**
 * Who is doing what.
 *
 * Thin on purpose: a lab of six needs to know who is running the extraction
 * this week, not a sprint board. See migration 0013.
 */
export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    detail: text('detail'),
    /** Null means nobody has picked it up yet, which is a useful state. */
    assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    /** open | doing | done */
    status: text('status').notNull().default('open'),
    /** A task for the whole lab rather than one person. */
    forEveryone: boolean('for_everyone').notNull().default(false),
    dueOn: date('due_on'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    assigneeIdx: index('tasks_assignee_idx').on(t.workspaceId, t.assignedTo, t.status),
    projectIdx: index('tasks_project_idx').on(t.projectId, t.status),
  }),
);

export type Task = typeof tasks.$inferSelect;

/** Something that happens on a day. Task deadlines live on the task. */
export const events = pgTable(
  'events',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    onDate: date('on_date').notNull(),
    /** "HH:MM" in the lab's local time, or null for all day. */
    atTime: text('at_time'),
    /** "HH:MM" when it was given a length, else null. */
    endTime: text('end_time'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({ dateIdx: index('events_workspace_date_idx').on(t.workspaceId, t.onDate) }),
);

/** Threaded discussion on a project, an experiment or a task. */
export const discussions = pgTable(
  'discussions',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    experimentId: uuid('experiment_id').references(() => experiments.id, { onDelete: 'cascade' }),
    /** Progress and feedback on one task, rather than a second comment table. */
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'cascade' }),
    /** Null for a top-level message; set for a reply. One level deep only. */
    parentId: uuid('parent_id'),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    /** An attachment shared in the conversation. Null for a plain message. */
    fileId: uuid('file_id').references(() => files.id, { onDelete: 'set null' }),
    /** Set on a direct message: the participants' ids, sorted, joined by '.'. */
    dmKey: text('dm_key'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    expIdx: index('discussions_experiment_idx').on(t.experimentId, t.createdAt),
    projIdx: index('discussions_project_idx').on(t.projectId, t.createdAt),
    parentIdx: index('discussions_parent_idx').on(t.parentId),
    taskIdx: index('discussions_task_idx').on(t.taskId, t.createdAt),
  }),
);

/** A PubMed record a researcher pinned to a project. */
export const literatureRefs = pgTable(
  'literature_refs',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    pmid: text('pmid').notNull(),
    title: text('title').notNull(),
    journal: text('journal'),
    year: text('year'),
    authors: text('authors'),
    note: text('note'),
    abstract: text('abstract'),
    addedById: uuid('added_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({ uniq: uniqueIndex('literature_refs_project_pmid_key').on(t.projectId, t.pmid) }),
);

export type Discussion = typeof discussions.$inferSelect;
export type LiteratureRef = typeof literatureRefs.$inferSelect;

/** An outstanding invitation to join a workspace. */
export const workspaceInvites = pgTable(
  'workspace_invites',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: workspaceRole('role').notNull().default('member'),
    /** Only the hash is stored; the raw token lives in the invite link. */
    tokenHash: text('token_hash').notNull(),
    invitedById: uuid('invited_by_id').references(() => users.id, { onDelete: 'set null' }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => ({
    tokenIdx: uniqueIndex('workspace_invites_token_key').on(t.tokenHash),
    emailIdx: index('workspace_invites_email_idx').on(t.email),
  }),
);

export type WorkspaceInvite = typeof workspaceInvites.$inferSelect;

/** One subscription per workspace. Seats are enforced from here. */
export const workspaceSubscriptions = pgTable(
  'workspace_subscriptions',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    plan: text('plan'),
    status: subscriptionStatus('status').notNull().default('trialing'),
    trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    /** From before payments moved to Stripe; no longer written. See migration 0025. */
    paypalSubscriptionId: text('paypal_subscription_id'),
    /** Stripe's customer (cus_…) and subscription (sub_…). Null for a trial or a comped lab. See migration 0030. */
    stripeCustomerId: text('stripe_customer_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    billingInterval: text('billing_interval').$type<'month' | 'year'>(),
    notifiedState: text('notified_state'),
    renewalReminderFor: timestamp('renewal_reminder_for', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ wsUniq: uniqueIndex('workspace_subscriptions_workspace_key').on(t.workspaceId) }),
);

/** Stripe (and before it PayPal) retries webhooks; recording event ids makes a replay a no-op. */
export const processedPaypalEvents = pgTable('processed_paypal_events', {
  id: text('id').primaryKey(),
  createdAt: createdAt(),
});

export type WorkspaceSubscription = typeof workspaceSubscriptions.$inferSelect;

/* ── inventory ──────────────────────────────────────────────────────────── */

/**
 * What the lab keeps on the shelf. One row per item, not per lot: "Anti-GFP
 * (Abcam ab290)" is the item, and each bottle of it is a lot below.
 */
export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category'),
    supplier: text('supplier'),
    catalogNumber: text('catalog_number'),
    unit: text('unit').notNull().default('unit'),
    reorderAt: numeric('reorder_at', { precision: 12, scale: 3 }),
    storage: text('storage'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({ workspaceIdx: index('inventory_items_workspace_idx').on(t.workspaceId) }),
);

/**
 * A specific lot. Traceability lives here: two lots of the same antibody are
 * not the same reagent, and a lot change is the usual reason a run that
 * worked in March stops reproducing in June.
 */
export const inventoryLots = pgTable(
  'inventory_lots',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    lotCode: text('lot_code').notNull(),
    quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull().default('0'),
    receivedOn: date('received_on'),
    expiresOn: date('expires_on'),
    openedOn: date('opened_on'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    itemIdx: index('inventory_lots_item_idx').on(t.itemId),
    workspaceIdx: index('inventory_lots_workspace_idx').on(t.workspaceId),
    codeUniq: uniqueIndex('inventory_lots_code_key').on(t.itemId, t.lotCode),
  }),
);

/** Which lot went into which run, and how much of it. */
export const experimentLots = pgTable(
  'experiment_lots',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    experimentId: uuid('experiment_id')
      .notNull()
      .references(() => experiments.id, { onDelete: 'cascade' }),
    lotId: uuid('lot_id')
      .notNull()
      .references(() => inventoryLots.id, { onDelete: 'cascade' }),
    quantity: numeric('quantity', { precision: 12, scale: 3 }),
    createdAt: createdAt(),
  },
  (t) => ({
    experimentIdx: index('experiment_lots_experiment_idx').on(t.experimentId),
    lotIdx: index('experiment_lots_lot_idx').on(t.lotId),
    pairUniq: uniqueIndex('experiment_lots_pair_key').on(t.experimentId, t.lotId),
  }),
);

/**
 * One trial per person, keyed on the normalised address.
 *
 * Kept apart from users and workspaces on purpose: deleting an account must
 * not hand back another trial, so this row outlives both.
 */
export const trialGrants = pgTable('trial_grants', {
  email: text('email').primaryKey(),
  workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'set null' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
});

/* ── pilot ──────────────────────────────────────────────────────────────── */

/**
 * What a pilot lab says about paying for this.
 *
 * One row per person, not per workspace. A PI and the postdoc who actually ran
 * the experiments rarely answer the same way, and the gap between them is the
 * part worth reading.
 */
export const pilotFeedback = pgTable(
  'pilot_feedback',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    wouldPay: text('would_pay').notNull(),
    /** Whole dollars per month. Null means they left it blank, not zero. */
    monthlyValue: integer('monthly_value'),
    blocker: text('blocker'),
    decisionMaker: text('decision_maker'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    userKey: uniqueIndex('pilot_feedback_user_key').on(t.workspaceId, t.userId),
  }),
);

export type PilotFeedback = typeof pilotFeedback.$inferSelect;

/** Who else may open a private file, besides the person who uploaded it. */
export const fileShares = pgTable(
  'file_shares',
  {
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.fileId, t.userId] }) }),
);

/** When each person last read each conversation, for unread markers. */
export const chatReads = pgTable(
  'chat_reads',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.userId, t.workspaceId, t.channel] }) }),
);

/**
 * Who put in or changed what, and when. Written in the same code path as the
 * change itself; label and detail keep what a thing was called at the time.
 */
export const activity = pgTable(
  'activity',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    subjectType: text('subject_type').notNull(),
    subjectId: uuid('subject_id'),
    label: text('label').notNull(),
    detail: text('detail'),
    href: text('href'),
    createdAt: createdAt(),
  },
  (t) => ({
    wsCreatedIdx: index('activity_workspace_created_idx').on(t.workspaceId, t.createdAt),
  }),
);

/**
 * Something that needs one person's attention. Read in the app; unread ones
 * go out as one batched email at the pace the person chose. See 0027.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    href: text('href').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    emailedAt: timestamp('emailed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => ({ userIdx: index('notifications_user_idx').on(t.userId, t.workspaceId, t.createdAt) }),
);

/** A name for a group conversation; its members are its dm key. See migration 0032. */
export const chatGroups = pgTable(
  'chat_groups',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    dmKey: text('dm_key').notNull(),
    name: text('name').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.workspaceId, t.dmKey] }) }),
);
