import JSZip from 'jszip';
import { toCsv } from '@/lib/csv';
import { experimentCode } from '@/lib/display';
import type { SessionContext } from './auth';
import * as q from './queries';
import { getFile } from './storage';

/**
 * Everything a lab has recorded, as one zip anyone can open without
 * Labhinge: spreadsheets (CSV) for the records, the methods as text, and the
 * uploaded files themselves. The answer to "what if this site goes away?"
 *
 * Built only from the same queries the pages use, so it holds exactly what
 * the person exporting may see: another lab's records, private experiments
 * they are not on, and other people's private files are never in it.
 * Direct messages are left out: they are the people's, not the lab's.
 */

/** Uploads past this total are listed in files.csv rather than copied in, so an export always finishes. */
export const MAX_EXPORT_FILE_BYTES = 500 * 1024 * 1024;

const day = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120) || 'file';

export async function buildLabExport(s: SessionContext): Promise<{ zip: Buffer; filename: string }> {
  const zip = new JSZip();
  const [projects, experiments, samples, tasks, protocols, files, messages, people] = await Promise.all([
    q.listProjects(s),
    q.listExperiments(s),
    q.listSamples(s),
    q.listTasks(s),
    q.listProtocols(s),
    q.listFiles(s),
    q.messagesVisibleTo(s, 20000),
    q.listWorkspaceMembers(s),
  ]);

  zip.file('people.csv', toCsv(['name', 'email', 'role'], people.map((p) => [p.name, p.email, p.role])));
  zip.file(
    'projects.csv',
    toCsv(['name', 'status', 'research question', 'description'], projects.map((p) => [p.name, p.status, p.researchQuestion, p.description])),
  );

  // Every run in full: one row each, plus its conditions, notes and result.
  const runRows: (string | number | null)[][] = [];
  const conditionRows: (string | null)[][] = [];
  const noteRows: (string | null)[][] = [];
  for (const e of experiments) {
    const r = await q.getExperimentRecord(s, e.id);
    const x = r.experiment;
    const code = `${experimentCode(x.number)} (${x.projectName})`;
    runRows.push([
      code, x.title, x.projectName, x.status, day(x.performedOn), x.researcherName, x.objective, x.hypothesis,
      x.protocolName ? `${x.protocolName} v${x.protocolVersion}` : null, x.protocolNotes, x.dataLocation,
      r.result?.summary ?? null, r.result?.observations ?? null, r.result?.conclusion ?? null, r.result?.nextSteps ?? null,
      r.samples.map((sm) => sm.code).join(' '), x.restricted ? 'private' : 'lab',
    ]);
    for (const c of r.conditions) conditionRows.push([code, c.name, c.value, c.unit]);
    for (const d of r.datasets) {
      const { dataset, columns } = await q.getDataset(s, d.id);
      const names = columns.map((c) => c.name);
      zip.file(
        `tables/${experimentCode(x.number)}-${safeName(d.name)}-${d.id.slice(0, 8)}.csv`,
        toCsv(names, dataset.rows.map((row) => names.map((n) => row[n]))),
      );
    }
    for (const n of r.notes) noteRows.push([code, day(n.createdAt), n.authorName, n.body]);
  }
  zip.file(
    'experiments.csv',
    toCsv(
      ['experiment', 'title', 'project', 'status', 'performed on', 'researcher', 'objective', 'hypothesis', 'protocol',
        'protocol notes', 'where the raw data is', 'summary', 'observations', 'conclusion', 'next steps', 'samples', 'visible to'],
      runRows,
    ),
  );
  zip.file('conditions.csv', toCsv(['experiment', 'name', 'value', 'unit'], conditionRows));
  zip.file('notes.csv', toCsv(['experiment', 'date', 'by', 'note'], noteRows));
  zip.file(
    'samples.csv',
    toCsv(['code', 'description', 'project', 'notes', 'added'], samples.map((sm) => [sm.code, sm.description, sm.projectName, sm.notes, day(sm.createdAt)])),
  );
  zip.file(
    'tasks.csv',
    toCsv(['task', 'status', 'due', 'for', 'detail'], tasks.map((t) => [t.title, t.status, t.dueOn, t.assigneeName ?? 'whole lab', t.detail])),
  );

  // Methods: every version of every protocol, as text.
  for (const p of protocols) {
    const { versions } = await q.getProtocolWithVersions(s, p.id);
    for (const v of versions) {
      const lines = [`${p.name}, version ${v.version}`, `${day(v.createdAt)}${v.authorName ? `, ${v.authorName}` : ''}`, v.changeNote ? `What changed: ${v.changeNote}` : '', v.filename ? `File: ${v.filename}` : '', '', v.body ?? '(the method is in the file)'];
      zip.file(`protocols/${safeName(p.name)}/v${v.version}.txt`, lines.filter((l, i) => l || i === 4).join('\n'));
    }
  }

  // Conversations the lab shares (channels, experiment and task threads); not direct messages.
  zip.file(
    'messages.csv',
    toCsv(
      ['when', 'by', 'where', 'message', 'attachment'],
      messages
        .filter((m) => !m.dmKey)
        .reverse()
        .map((m) => [
          new Date(m.createdAt).toISOString(),
          m.authorName,
          m.experimentNumber ? experimentCode(m.experimentNumber) : m.taskTitle ? `task: ${m.taskTitle}` : m.projectName ? `#${m.projectName}` : '#lab',
          m.body,
          m.fileName,
        ]),
    ),
  );

  // The files themselves, as far as the size budget allows; the rest are listed.
  let budget = MAX_EXPORT_FILE_BYTES;
  const seen = new Set<string>();
  const fileRows: (string | number | null)[][] = [];
  for (const f of files) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    let inZip = '';
    if (!f.sourceUrl) {
      const row = await q.getFileForDownload(s, f.id);
      if (row.storageKey && row.byteSize <= budget) {
        try {
          const path = `files/${f.id.slice(0, 8)}-${safeName(f.filename)}`;
          zip.file(path, await getFile(row.storageKey));
          budget -= row.byteSize;
          inZip = path;
        } catch {
          inZip = '(could not be read)';
        }
      } else if (row.storageKey) {
        inZip = '(too large for this export: download it from Labhinge)';
      }
    }
    fileRows.push([f.filename, f.sourceUrl ?? '', f.byteSize, day(f.createdAt), f.uploaderName, f.experimentTitle ?? '', inZip]);
  }
  zip.file('files.csv', toCsv(['file', 'link', 'bytes', 'added', 'by', 'experiment', 'in this zip at'], fileRows));

  zip.file(
    'README.txt',
    [
      `${s.workspaceName}: everything recorded in Labhinge, exported ${new Date().toISOString().slice(0, 10)} by ${s.userName}.`,
      '',
      'The .csv files open in Excel, Google Sheets or Numbers. protocols/ holds every version of every method as text,',
      'tables/ every data table, and files/ the uploaded files. Direct messages are not included. Private experiments are included only if the',
      'person who exported this could see them, and are marked in the "visible to" column of experiments.csv.',
      'A cell that would otherwise start with = + - or @ begins with an apostrophe so no spreadsheet runs it as a formula.',
    ].join('\n'),
  );

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const stamp = new Date().toISOString().slice(0, 10);
  return { zip: buffer, filename: `${safeName(s.workspaceName)}-labhinge-export-${stamp}.zip` };
}
