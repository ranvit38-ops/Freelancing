import { LockIcon } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { FileLink, FileThumb } from '@/components/file-link';
import Link from 'next/link';
import { StoredImage } from '@/components/stored-image';
import { SheetLink, SheetRefresh } from '@/components/sheet-link';
import { driveAppId } from '@/lib/drive';
import { maxBytesFor } from '@/server/storage';
import { RecordLotUseForm, RemoveLotUseButton } from '@/components/inventory-forms';
import { notFound } from 'next/navigation';
import { CompletenessPanel } from '@/components/completeness-panel';
import { AttachLink } from '@/components/attach-link';
import { PasteDataset } from '@/components/paste-dataset';
import { TableEditor } from '@/components/table-editor';
import { Discussion } from '@/components/discussion';
import { ExperimentAccess } from '@/components/experiment-access';
import { LocalDateTime } from '@/components/local-date-time';
import { NoteForm } from '@/components/note-form';
import { ConfirmSubmit, FileUpload } from '@/components/file-upload';
import { StatusBadge } from '@/components/records';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardHeader,
  DefinitionList,
  EmptyState,
  PageHeader,
  Prose,
  Select,
  Textarea,
} from '@/components/ui';
import { checkCompleteness } from '@/lib/completeness';
import { experimentCode, experimentStatusLabel, formatBytes, formatDate } from '@/lib/display';
import { embedUrl, googleEditor, providerLabel } from '@/lib/links';
import type { ExperimentStatus } from '@/db/schema';
import {
  deleteExperimentAction,
  deleteNoteAction,
  setExperimentStatusAction,
} from '@/server/actions/records';
import { labAiReady } from '@/server/ai/access';
import { NotFoundInWorkspaceError, requireSession } from '@/server/authz';
import { markNotificationsReadFor } from '@/server/queries';
import { getExperimentAccess, getExperimentRecord, listDiscussion, listWorkspaceMembers,
  lotsForExperiment,
  lotOptions,
} from '@/server/queries';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: { params: Promise<{ experimentId: string }> }) {
  const params = await props.params;
  try {
    const session = await requireSession();
    const { experiment } = await getExperimentRecord(session, params.experimentId);
    return { title: `${experimentCode(experiment.number)} · ${experiment.title}` };
  } catch {
    return { title: 'Experiment' };
  }
}

export default async function ExperimentPage(props: { params: Promise<{ experimentId: string }> }) {
  const params = await props.params;
  const session = await requireSession();
  const aiReady = await labAiReady(session);
  let record;
  try {
    record = await getExperimentRecord(session, params.experimentId);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) notFound();
    throw error;
  }

  const { experiment, conditions, samples, result, notes, files, datasets } = record;
  // Seeing the record counts as reading what you were notified about on it.
  await markNotificationsReadFor(session, `/experiments/${experiment.id}`);
  // Linking needs the picker (API key and app id); refreshing only a token.
  const drive = {
    clientId: process.env.GOOGLE_API_KEY ? (process.env.GOOGLE_CLIENT_ID ?? null) : null,
    apiKey: process.env.GOOGLE_API_KEY ?? null,
    appId: driveAppId(process.env.GOOGLE_CLIENT_ID),
  };
  // Only what was written: an empty Result card is normal, not a gap.
  const resultSections = [
    { label: 'Summary', value: result?.summary ?? null },
    { label: 'Observations', value: result?.observations ?? null },
    { label: 'Conclusion', value: result?.conclusion ?? null },
    { label: 'Next steps', value: result?.nextSteps ?? null },
  ].filter((section) => section.value?.trim());
  const canModerate = session.role === 'owner' || session.role === 'admin';
  const messages = await listDiscussion(session, { experimentId: experiment.id });
  const [lotsUsed, availableLots, access, labPeople] = await Promise.all([
    lotsForExperiment(session, experiment.id),
    lotOptions(session),
    getExperimentAccess(session, experiment.id),
    listWorkspaceMembers(session),
  ]);

  const report = checkCompleteness({
    objective: experiment.objective,
    hypothesis: experiment.hypothesis,
    protocolName: experiment.protocolName,
    protocolVersion: experiment.protocolVersion,
    conditionCount: conditions.length,
    sampleCount: samples.length,
    datasetCount: datasets.length,
    fileCount: files.length,
    dataLocation: experiment.dataLocation,
    summary: result?.summary ?? null,
    observations: result?.observations ?? null,
    conclusion: result?.conclusion ?? null,
    nextSteps: result?.nextSteps ?? null,
    noteCount: notes.length,
  });

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/projects/${experiment.projectId}`} className="hover:text-fg">
            {experiment.projectName}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-base text-subtle">
              {experimentCode(experiment.number)}
            </span>
            {experiment.title}
          </span>
        }
        description={experiment.objective ?? undefined}
        actions={
          <>
            <ButtonLink href={`/experiments/${experiment.id}/edit`}>Edit</ButtonLink>
            {experiment.projectIsExample ? null : (
              <ButtonLink href={`/experiments/new?from=${experiment.id}`} tone="secondary">
                Run again
              </ButtonLink>
            )}
            <ButtonLink href={`/projects/${experiment.projectId}/compare?ids=${experiment.id}`} tone="secondary">
              Compare
            </ButtonLink>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <StatusBadge status={experiment.status} />
        {access.restricted ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber/15 px-2.5 py-0.5 text-xs font-medium text-fg" data-private-badge>
            <LockIcon className="h-3 w-3" />
            Private: {access.memberIds.length} {access.memberIds.length === 1 ? 'person' : 'people'}
          </span>
        ) : null}
        {experiment.repeatsExperimentId ? (
          <Link
            href={`/experiments/${experiment.repeatsExperimentId}`}
            className="text-sm text-muted underline underline-offset-2 hover:text-fg"
          >
            Repeats an earlier experiment
          </Link>
        ) : null}
        <form action={setExperimentStatusAction} className="ml-auto flex items-center gap-2">
          <input type="hidden" name="experimentId" value={experiment.id} />
          <label htmlFor="status-change" className="shrink-0 whitespace-nowrap text-sm text-muted">
            Set status
          </label>
          <Select id="status-change" name="status" defaultValue={experiment.status} className="!w-44">
            {(Object.keys(experimentStatusLabel) as ExperimentStatus[]).map((s) => (
              <option key={s} value={s}>
                {experimentStatusLabel[s]}
              </option>
            ))}
          </Select>
          <Button type="submit" tone="secondary" size="sm">
            Update
          </Button>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold tracking-tight">Record</h2>
            <DefinitionList
              items={[
                { term: 'Date performed', value: experiment.performedOn ? formatDate(experiment.performedOn) : <span className="text-muted">Not recorded</span> },
                { term: 'Researcher', value: experiment.researcherName ?? 'not recorded' },
                {
                  term: 'Protocol',
                  value: experiment.protocolName ? (
                    <Link
                      href={`/protocols/${experiment.protocolId}`}
                      className="underline underline-offset-2"
                    >
                      {experiment.protocolName} v{experiment.protocolVersion}
                    </Link>
                  ) : (
                    <span className="text-subtle">None linked</span>
                  ),
                },
                { term: 'Recorded', value: formatDate(experiment.createdAt) },
              ]}
            />
            <div className="mt-5 space-y-4 border-t border-line pt-5">
              <div>
                <h3 className="text-xs font-medium text-subtle">Purpose of this run</h3>
                <div className="mt-1">
                  <Prose text={experiment.objective} />
                </div>
              </div>
              {experiment.researchQuestion ? (
                <div>
                  <h3 className="text-xs font-medium text-subtle">
                    Project question and hypothesis
                  </h3>
                  <div className="mt-1 text-muted">
                    <Prose text={experiment.researchQuestion} />
                  </div>
                </div>
              ) : null}
              {experiment.hypothesis ? (
                <div>
                  <h3 className="text-xs font-medium text-subtle">Hypothesis</h3>
                  <div className="mt-1">
                    <Prose text={experiment.hypothesis} />
                  </div>
                </div>
              ) : null}
              <div>
                <h3 className="text-xs font-medium text-subtle">
                  Original data
                </h3>
                <div className={experiment.dataLocation ? 'mt-1 break-all font-mono text-sm' : 'mt-1 text-sm'}>
                  <Prose text={experiment.dataLocation} />
                </div>
              </div>
              {experiment.protocolNotes ? (
                <div>
                  <h3 className="text-xs font-medium text-subtle">
                    Protocol deviations
                  </h3>
                  <div className="mt-1">
                    <Prose text={experiment.protocolNotes} />
                  </div>
                </div>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Notes"
              description="The running log of this run, newest first, each stamped with who and when."
            />
            <NoteForm experimentId={experiment.id} />
            {notes.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {notes.map((note) => (
                  <li key={note.id} className="px-5 py-4">
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs text-subtle">
                      <span>
                        {note.authorName ?? 'Unknown'} · <LocalDateTime value={note.createdAt} />
                      </span>
                      {note.authorId === session.userId || canModerate ? (
                        <form action={deleteNoteAction}>
                          <input type="hidden" name="experimentId" value={experiment.id} />
                          <input type="hidden" name="noteId" value={note.id} />
                          <ConfirmSubmit
                            tone="ghost"
                            size="sm"
                            message="Delete this note? This cannot be undone."
                          >
                            Delete
                          </ConfirmSubmit>
                        </form>
                      ) : null}
                    </div>
                    <RichText text={note.body} />
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Conditions" description={`${conditions.length} recorded`} />
            {conditions.length === 0 ? (
              <EmptyState
                title="No conditions recorded"
                description="Temperature, pH, concentration, duration, whatever you controlled."
                action={
                  <ButtonLink href={`/experiments/${experiment.id}/edit`} size="sm" tone="secondary">
                    Add conditions
                  </ButtonLink>
                }
              />
            ) : (
              <div tabIndex={0} role="region" aria-label="Conditions" className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-subtle">
                      <th scope="col" className="px-5 py-2 font-medium">Condition</th>
                      <th scope="col" className="px-5 py-2 font-medium">Value</th>
                      <th scope="col" className="px-5 py-2 font-medium">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {conditions.map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-2.5">{c.name}</td>
                        <td className="px-5 py-2.5 font-mono tabular-nums">{c.value}</td>
                        <td className="px-5 py-2.5 text-muted">{c.unit ?? 'not recorded'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Result" />
            <div className="space-y-4 px-5 py-4">
              {resultSections.length === 0 ? (
                <p className="text-sm text-muted">
                  Nothing written here, which is fine: analysis usually lives in your own code and reports.
                  Link the report under Files and data.
                </p>
              ) : null}
              {resultSections.map((section) => (
                <div key={section.label}>
                  <h3 className="text-xs font-medium text-subtle">
                    {section.label}
                  </h3>
                  <div className="mt-1">
                    <Prose text={section.value} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Files and data" description={`${files.length} attached`} />
            <div className="space-y-5 px-5 py-4">
              <FileUpload experimentId={experiment.id} videoMb={maxBytesFor('clip.mp4') / (1024 * 1024)} />
              <div className="border-t border-line pt-5">
                <SheetLink experimentId={experiment.id} drive={drive} />
              </div>
              <div className="border-t border-line pt-5">
                <AttachLink experimentId={experiment.id} />
              </div>
            </div>
            {files.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {files.map((f) => {
                  const embed = f.sourceUrl ? embedUrl(f.sourceUrl, f.provider ?? 'web') : null;
                  const editor = f.sourceUrl ? googleEditor(f.sourceUrl) : null;
                  return (
                    <li key={f.id} className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <FileThumb id={f.id} filename={f.filename} sourceUrl={f.sourceUrl} />
                        <FileLink id={f.id} filename={f.filename} sourceUrl={f.sourceUrl} className="min-w-0 flex-1 truncate text-sm" />
                        <span className="shrink-0 text-xs text-subtle">
                          {f.sourceUrl
                            ? providerLabel[f.provider ?? 'web']
                            : formatBytes(f.byteSize)}
                        </span>
                      </div>
                      {f.driveFileId ? (
                        <SheetRefresh
                          fileId={f.id}
                          clientId={drive.clientId}
                          syncedAt={f.driveSyncedAt ? f.driveSyncedAt.toISOString() : null}
                        />
                      ) : null}
                      {embed ? (
                        <div className="mt-2 aspect-video w-full max-w-xl overflow-hidden rounded-lg border border-line">
                          <iframe
                            src={embed}
                            title={f.filename}
                            allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture"
                            allowFullScreen
                            loading="lazy"
                            className="h-full w-full"
                          />
                        </div>
                      ) : null}
                      {editor ? (
                        <details className="mt-2" open={editor.kind === 'sheet'}>
                          <summary className="cursor-pointer text-sm text-muted hover:text-fg">
                            Edit here
                          </summary>
                          {/* Google's own editor, signed in as the viewer: their permissions, their edits. */}
                          <iframe
                            src={editor.editUrl}
                            title={f.filename}
                            loading="lazy"
                            className="mt-2 h-[520px] w-full rounded-lg border border-line bg-surface"
                          />
                          <p className="mt-1.5 text-xs text-subtle">
                            Edits save to the {editor.item} itself. If it asks you to sign in or shows nothing,{' '}
                            <a href={editor.editUrl} target="_blank" rel="noreferrer noopener" className="underline">
                              open it in {editor.label}
                            </a>
                            . Its sharing settings decide who in the lab can see or change it.
                          </p>
                        </details>
                      ) : null}
                      {!f.sourceUrl && f.contentType.startsWith('video/') ? (
                        <video
                          controls
                          preload="metadata"
                          src={`/api/files/${f.id}`}
                          className="mt-2 w-full max-w-xl rounded-lg border border-line bg-black"
                        >
                          Your browser cannot play this file.{' '}
                          <a href={`/api/files/${f.id}`}>Download it instead.</a>
                        </video>
                      ) : null}
                      {!f.sourceUrl && f.contentType.startsWith('image/') ? (
                        <StoredImage
                          src={`/api/files/${f.id}`}
                          alt={f.filename}
                          loading="lazy"
                          className="mt-2 max-h-80 w-auto max-w-xl rounded-lg border border-line"
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {datasets.length > 0 ? (
              <ul className="divide-y divide-line border-t border-line">
                {datasets.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                    <Link
                      href={`/datasets/${d.id}`}
                      className="min-w-0 flex-1 truncate text-sm font-medium underline underline-offset-2"
                    >
                      {d.name}
                    </Link>
                    <Badge tone="accent">{d.rowCount} rows</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            <details className="border-t border-line" data-type-table>
              <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-accent hover:underline">
                + Type a table
              </summary>
              <TableEditor experimentId={experiment.id} />
            </details>
            <PasteDataset experimentId={experiment.id} />
          </Card>

          <Discussion
            messages={messages}
            experimentId={experiment.id}
            currentUserId={session.userId}
            returnTo={`/experiments/${experiment.id}`}
          />
        </div>

        <div className="space-y-5">
          <ExperimentAccess
            experimentId={experiment.id}
            restricted={access.restricted}
            memberIds={access.memberIds}
            people={labPeople.map((p) => ({ id: p.id, name: p.name, role: p.role }))}
            canManage={access.canManage}
            currentUserId={session.userId}
          />
          <CompletenessPanel report={report} />

          {/* Only older runs recorded sample IDs; new runs keep them in their sheet. */}
          {samples.length > 0 ? (
            <Card>
              <CardHeader title="Samples" description={`${samples.length} used`} />
              <ul className="divide-y divide-line">
                {samples.map((s) => (
                  <li key={s.id}>
                    <Link href={`/samples/${s.id}`} className="block px-5 py-2.5 hover:bg-raised">
                      <span className="font-mono text-sm">{s.code}</span>
                      {s.description ? (
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {s.description}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Reagent lots"
              description={
                lotsUsed.length === 0
                  ? 'Nothing recorded'
                  : `${lotsUsed.length} recorded`
              }
            />
            {lotsUsed.length > 0 ? (
              <ul className="divide-y divide-line">
                {lotsUsed.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-2.5">
                    <Link href={`/inventory/${l.itemId}`} className="min-w-0 flex-1 hover:text-fg">
                      <span className="block truncate text-sm">{l.itemName}</span>
                      <span className="block truncate font-mono text-xs text-subtle">
                        lot {l.lotCode}
                        {l.quantity ? ` · ${Number(l.quantity)} ${l.unit}` : ''}
                      </span>
                    </Link>
                    <RemoveLotUseButton experimentId={experiment.id} lotId={l.lotId} />
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={lotsUsed.length > 0 ? 'border-t border-line' : ''}>
              <RecordLotUseForm experimentId={experiment.id} options={availableLots} />
            </div>
          </Card>

          <Card>
            <CardHeader title="LabBot" />
            <div className="px-5 py-4">
              <p className="text-sm text-muted">
                {aiReady
                  ? 'LabBot reads this experiment against its own record and the related runs in this project.'
                  : 'LabBot is coming soon. The check for what this record is missing works now.'}
              </p>
              <ButtonLink
                href={`/experiments/${experiment.id}/analysis`}
                tone="secondary"
                size="sm"
                className="mt-3"
              >
                {aiReady ? 'Analyse with LabBot' : 'Check the record'}
              </ButtonLink>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold tracking-tight">Danger zone</h2>
            <p className="mt-1 text-sm text-muted">
              Deleting removes this experiment and everything attached to it.
            </p>
            <form action={deleteExperimentAction} className="mt-3">
              <input type="hidden" name="experimentId" value={experiment.id} />
              <ConfirmSubmit
                tone="danger"
                size="sm"
                message={`Delete ${experimentCode(experiment.number)} and all of its conditions, notes and data? This cannot be undone.`}
              >
                Delete experiment
              </ConfirmSubmit>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
