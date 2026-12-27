'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AudiencePicker, useAudience, type Member } from './audience-picker';
import { DriveImport } from './drive-import';

/**
 * Upload straight to the lab's files, from the Files page.
 *
 * There was no way to do this at all: files could only be attached to an
 * experiment or a chat message. Sometimes a file is just a file — the
 * safety sheet, the grant, the slides from group meeting.
 */
export function FileDrop({
  members,
  drive,
  into,
}: {
  members: Member[];
  /** Google Drive import settings; null when it is not switched on. */
  drive?: { clientId: string | null; apiKey: string | null; appId: string | null };
  /** Upload straight into a project folder or a protocol; always shared with the lab. */
  into?: { projectId?: string; protocolId?: string; folder?: string | null; label: string };
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const audience = useAudience();
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  // Files dropped before anyone was picked wait here instead of being lost.
  const [waiting, setWaiting] = useState<File[]>([]);

  // Files chosen before this page's scripts loaded (a slow phone, a busy
  // laptop) sit in the input without a change event ever reaching us; pick
  // them up once, or the upload is silently lost.
  const pickedUp = useRef(false);
  useEffect(() => {
    const files = input.current?.files;
    if (pickedUp.current || !files?.length) return;
    pickedUp.current = true;
    void upload(Array.from(files));
    // Once, on mount: upload only reads state that is already initial here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(files: File[]) {
    if (files.length === 0) return;
    setErrors([]);
    setNotice(null);
    if (!into && audience.value === 'people' && audience.chosen.length === 0) {
      setWaiting(files);
      if (input.current) input.current.value = '';
      return;
    }
    setWaiting([]);
    const failed: string[] = [];
    let sent = 0;
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading ${file.name} (${i + 1} of ${files.length})…`);
      const body = new FormData();
      body.set('file', file);
      if (into) {
        if (into.projectId) body.set('projectId', into.projectId);
        if (into.protocolId) body.set('protocolId', into.protocolId);
        if (into.folder) body.set('folder', into.folder);
      } else {
        body.set('audience', audience.value);
        for (const id of audience.chosen) body.append('shareWith', id);
        // Tell the people it is for: #lab for everyone, a DM for chosen people.
        body.set('announce', '1');
      }
      try {
        const response = await fetch('/api/team/files', { method: 'POST', body });
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { error?: string };
          failed.push(payload.error ?? `${file.name} could not be uploaded.`);
        } else {
          sent += 1;
        }
      } catch {
        failed.push(`${file.name} could not be uploaded. Check your connection.`);
      }
    }
    setProgress(null);
    setErrors(failed);
    if (sent > 0) {
      const names = members.filter((m) => audience.chosen.includes(m.id)).map((m) => m.name || m.email);
      setNotice(
        into
          ? `Added to ${into.label}. Everyone in the lab can open it.`
          : audience.value === 'everyone'
          ? `Shared with the lab and posted in #lab.`
          : audience.value === 'people'
            ? names.length === 1
              ? `Shared with ${names[0]}. They got it as a direct message.`
              : `Shared with ${names.join(', ')} in a group message.`
            : 'Saved. Only you can see it.',
      );
    }
    if (input.current) input.current.value = '';
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        className={`rounded-xl border-2 border-dashed px-5 py-7 text-center transition ${
          over ? 'scale-[1.02] border-accent bg-accent/5 shadow-pop' : 'border-line bg-raised'
        }`}
      >
        <p className="text-sm font-medium">{progress ?? 'Drag files here to upload them'}</p>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={progress !== null}
          className="mt-3 h-9 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          Choose files
        </button>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          aria-label="Choose files to upload"
          onChange={(e) => void upload(Array.from(e.target.files ?? []))}
        />
      </div>
      {into ? null : (
        <AudiencePicker
          members={members}
          value={audience.value}
          onChange={audience.setValue}
          chosen={audience.chosen}
          onChoose={audience.setChosen}
        />
      )}
      {waiting.length > 0 && audience.value === 'people' ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            {waiting.length === 1 ? waiting[0]!.name : `${waiting.length} files`} ready.{' '}
            {audience.chosen.length === 0 ? 'Tick the people it is for above, then share it.' : null}
          </span>
          <button
            type="button"
            disabled={audience.chosen.length === 0 || progress !== null}
            onClick={() => void upload(waiting)}
            className="h-8 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            Share {waiting.length === 1 ? 'it' : 'them'}
          </button>
          <button type="button" onClick={() => setWaiting([])} className="text-xs text-muted hover:text-fg">
            Cancel
          </button>
        </div>
      ) : null}
      {drive && !into ? <DriveImport {...drive} audience={audience} /> : null}
      {notice ? (
        <p role="status" className="rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok">
          {notice}
        </p>
      ) : null}
      {errors.map((error) => (
        <p key={error} role="alert" className="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ))}
    </div>
  );
}
