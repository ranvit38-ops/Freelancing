'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

type Result = {
  added: { id: string; name: string }[];
  lots: { itemId: string; name: string; lotCode: string }[];
  already: string[];
  found: number;
  unreadable: string;
};

/**
 * Drop the lab's materials document here and its items are added to
 * Materials straight away: what was added is listed, with links, so anything
 * misread can be fixed or deleted on the spot.
 */
export function MaterialsImport({ aiOn }: { aiOn: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  async function send(file: File | undefined) {
    if (!file || busy) return;
    setError('');
    setResult(null);
    setBusy(`Reading ${file.name}… this takes up to a minute for a long PDF.`);
    const body = new FormData();
    body.set('file', file);
    try {
      const response = await fetch('/api/inventory/import', { method: 'POST', body });
      const payload = (await response.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!response.ok) setError(payload.error ?? 'That file could not be imported.');
      else {
        setResult(payload as Result);
        router.refresh();
      }
    } catch {
      setError('Could not reach the server. Check the connection and try again.');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <section aria-labelledby="materials-import" className="mb-5 rounded-xl border border-line bg-surface p-5">
      <h2 id="materials-import" className="text-sm font-semibold">
        Import your materials from a document
      </h2>
      <p className="mt-1 text-sm text-muted">
        A PDF of how your lab organises its reagents, a freezer map, an inventory spreadsheet or an order list. Each
        item is added here with its supplier, catalogue number, storage place, lot, amount and expiry, wherever the
        document says them. Nothing is made up: anything not written stays blank.
      </p>
      {aiOn ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void send(e.dataTransfer.files[0]);
          }}
          className={`mt-3 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm ${over ? 'border-accent bg-accent/5' : 'border-line bg-raised'}`}
        >
          <p className="font-medium">{busy ?? 'Drop a PDF, Word, Excel or CSV file here'}</p>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => input.current?.click()}
            className="mt-2 h-9 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
          >
            Choose a file
          </button>
          <input
            ref={input}
            type="file"
            accept=".pdf,.docx,.xlsx,.csv,.tsv,.txt"
            className="sr-only"
            aria-label="Choose a materials document to import"
            data-materials-input
            onChange={(e) => void send(e.target.files?.[0])}
          />
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm text-muted">
          Importing needs AI, which is not switched on for this site yet. A lab owner can add the lab&rsquo;s own Claude
          key in Settings. Until then, add items one at a time with New item.
        </p>
      )}
      {error ? (
        <p role="alert" className="mt-3 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {result ? (
        <div role="status" className="mt-3 space-y-2 rounded-lg bg-ok/10 px-3 py-2 text-sm" data-materials-result>
          <p className="font-medium text-ok">
            Found {result.found} {result.found === 1 ? 'entry' : 'entries'}: added {result.added.length} new{' '}
            {result.added.length === 1 ? 'item' : 'items'}
            {result.lots.length ? ` and ${result.lots.length} ${result.lots.length === 1 ? 'lot' : 'lots'}` : ''}. Check
            them; anything misread can be edited or deleted.
          </p>
          {result.added.length ? (
            <p className="text-fg">
              {result.added.map((a, i) => (
                <span key={a.id}>
                  {i > 0 ? ', ' : ''}
                  <Link href={`/inventory/${a.id}`} className="underline underline-offset-2">
                    {a.name}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
          {result.already.length ? <p className="text-muted">Already here, not added again: {result.already.join(', ')}.</p> : null}
          {result.unreadable ? <p className="text-warn">{result.unreadable}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
