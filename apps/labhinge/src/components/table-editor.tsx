'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { saveTableAction } from '@/server/actions/datasets';
import { noState } from '@/server/actions/types';
import { MAX_GRID_CELLS, pastedCells, placeCells } from '@/lib/table-grid';
import { SubmitButton } from './submit-button';
import { Button, Field, FormError, Input, XIcon } from './ui';

const NEW_GRID = [['Sample ID', '', '', ''], ...Array.from({ length: 5 }, () => ['', '', '', ''])];

/**
 * A small spreadsheet: one row per sample, one column per variable. Enter and
 * the arrow keys move as they do in Excel, and a block copied from Excel or
 * Sheets pastes into the cell it is dropped on.
 */
export function TableEditor({
  experimentId,
  dataset,
}: {
  experimentId: string;
  dataset?: { id: string; name: string; grid: string[][]; version: string; copy: boolean };
}) {
  const [state, action] = useActionState(saveTableAction, noState);
  const [grid, setGrid] = useState(dataset?.grid ?? NEW_GRID);
  const [tooBig, setTooBig] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const goTo = useRef<[number, number] | null>(null);
  const width = grid[0]!.length;

  // Focus moves after the new row exists.
  useEffect(() => {
    if (!goTo.current) return;
    const [r, c] = goTo.current;
    goTo.current = null;
    box.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`)?.focus();
  });

  useEffect(() => {
    if (state.error || state.fieldErrors) saving.current = false;
  }, [state]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!saving.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(next: string[][]) {
    const big = next.length * next[0]!.length > MAX_GRID_CELLS;
    setTooBig(big);
    if (big) return;
    setDirty(true);
    setGrid(next);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    if (e.nativeEvent.isComposing) return;
    const down = e.key === 'Enter' || e.key === 'ArrowDown';
    if (!down && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const to = down ? r + 1 : r - 1;
    if (to < 0) return;
    if (to < grid.length) {
      box.current?.querySelector<HTMLInputElement>(`[data-cell="${to}-${c}"]`)?.focus();
    } else if (e.key === 'Enter') {
      goTo.current = [to, c];
      change([...grid, Array<string>(width).fill('')]);
    }
  }

  function onPaste(e: React.ClipboardEvent, r: number, c: number) {
    const block = pastedCells(e.clipboardData.getData('text/plain'));
    if (!block) return;
    e.preventDefault();
    change(placeCells(grid, r, c, block));
  }

  const cell = (r: number, c: number) => (
    <input
      data-cell={`${r}-${c}`}
      data-no-format
      value={grid[r]![c]}
      onChange={(e) => change(grid.map((row, i) => (i === r ? row.map((v, j) => (j === c ? e.target.value : v)) : row)))}
      onKeyDown={(e) => onKeyDown(e, r, c)}
      onPaste={(e) => onPaste(e, r, c)}
      aria-label={r === 0 ? `Column ${c + 1} name` : `${grid[0]![c] || `Column ${c + 1}`}, row ${r}`}
      placeholder={r === 0 ? `Column ${c + 1}` : undefined}
      autoComplete="off"
      className={`h-9 w-full min-w-[7.5rem] bg-transparent px-2.5 text-sm tabular-nums focus:relative focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-accent ${r === 0 ? 'font-medium' : ''}`}
    />
  );
  const remove = 'inline-flex h-6 w-6 items-center justify-center rounded text-subtle hover:bg-danger/5 hover:text-danger';

  return (
    <form action={action} onSubmit={() => (saving.current = true)} className="space-y-3 px-5 py-4" data-table-editor>
      <input type="hidden" name="experimentId" value={experimentId} />
      {dataset ? <input type="hidden" name="datasetId" value={dataset.id} /> : null}
      {dataset ? <input type="hidden" name="version" value={dataset.version} /> : null}
      <input type="hidden" name="grid" value={JSON.stringify(grid)} />
      <FormError>{state.error}</FormError>
      <Field label="Table name" htmlFor="table-name" optional={!dataset}>
        <Input id="table-name" name="name" maxLength={200} defaultValue={dataset?.name} onChange={() => setDirty(true)} />
      </Field>
      <p className="text-xs text-muted">
        One row per sample, one column per variable. Name the columns in the top row. Enter moves down, and you can paste
        cells copied from Excel.
      </p>
      <div ref={box} tabIndex={0} role="region" aria-label="Editable table" className="max-h-[28rem] overflow-auto rounded-lg border border-line">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-raised">
              <td className="w-10" />
              {grid[0]!.map((_, c) => (
                <th key={c} scope="col" className="border-b border-l border-line p-0 text-left">
                  <div className="flex items-center pr-1">
                    {cell(0, c)}
                    {width > 1 ? (
                      <button
                        type="button"
                        className={remove}
                        aria-label={`Remove column ${grid[0]![c] || c + 1}`}
                        onClick={() => change(grid.map((row) => row.filter((_, j) => j !== c)))}
                      >
                        <XIcon />
                      </button>
                    ) : null}
                  </div>
                </th>
              ))}
              <td className="w-8 border-b border-l border-line" />
            </tr>
          </thead>
          <tbody>
            {grid.slice(1).map((_, i) => {
              const r = i + 1;
              return (
                <tr key={r} className="border-b border-line last:border-0">
                  <th scope="row" className="w-10 bg-raised text-center text-xs font-normal text-muted">
                    {r}
                  </th>
                  {grid[r]!.map((_, c) => (
                    <td key={c} className="border-l border-line p-0">
                      {cell(r, c)}
                    </td>
                  ))}
                  <td className="w-8 border-l border-line text-center">
                    {grid.length > 2 ? (
                      <button
                        type="button"
                        className={remove}
                        aria-label={`Remove row ${r}`}
                        onClick={() => change(grid.filter((_, j) => j !== r))}
                      >
                        <XIcon />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {tooBig ? (
        <FormError>
          That is more than {MAX_GRID_CELLS.toLocaleString('en-GB')} cells, so nothing was added. Upload it as a file instead.
        </FormError>
      ) : null}
      {state.fieldErrors?.grid ? <FormError>{state.fieldErrors.grid}</FormError> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" tone="secondary" size="sm" onClick={() => change([...grid, Array<string>(width).fill('')])}>
          Add row
        </Button>
        <Button type="button" tone="secondary" size="sm" onClick={() => change(grid.map((row) => [...row, '']))}>
          Add column
        </Button>
        <span className="flex-1" />
        {dataset ? (
          <Link href={`/datasets/${dataset.id}`} className="text-sm text-muted underline underline-offset-2 hover:text-fg">
            Cancel
          </Link>
        ) : null}
        <SubmitButton size="sm" pendingLabel="Saving…">
          {dataset?.copy ? 'Save as a copy' : 'Save table'}
        </SubmitButton>
      </div>
    </form>
  );
}
