/**
 * The editable table: a plain grid of text, first row the column names.
 * Pure helpers shared by the browser and the server.
 */

/** More cells than this is slow to edit in a page; Excel is the right tool. */
export const MAX_GRID_CELLS = 2000;

/** Cells copied from Excel or Sheets, or null when it is a single value. */
export function pastedCells(text: string): string[][] | null {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  if (lines.length === 1 && !text.includes('\t')) return null;
  return lines.map((line) => line.split('\t').map((c) => c.trim()));
}

/** Puts a pasted block at a cell, growing the grid to fit. */
export function placeCells(grid: string[][], row: number, col: number, block: string[][]): string[][] {
  const width = Math.max(grid[0]?.length ?? 0, col + Math.max(...block.map((r) => r.length)));
  const height = Math.max(grid.length, row + block.length);
  return Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => block[r - row]?.[c - col] ?? grid[r]?.[c] ?? ''),
  );
}

/**
 * Grid to named columns and rows. Empty rows and empty columns are dropped.
 * A column with values but no name is kept and named, and repeated names are
 * numbered, because a value silently lost is the one thing this must not do.
 */
export function gridToTable(grid: string[][]): { names: string[]; rows: Record<string, string>[] } {
  const cells = grid.map((r) => r.map((c) => c.trim()));
  const [header = [], ...body] = cells;
  const width = Math.max(0, ...cells.map((r) => r.length));
  const used = Array.from({ length: width }, (_, c) => c).filter((c) => header[c] || body.some((r) => r[c]));
  const taken = new Set(used.map((c) => header[c]).filter(Boolean));
  const seen = new Set<string>();
  const names = used.map((c) => {
    const base = header[c] || `Column ${c + 1}`;
    let name = base;
    for (let n = 2; seen.has(name) || (name !== header[c] && taken.has(name)); n++) name = `${base} (${n})`;
    seen.add(name);
    return name;
  });
  const rows = body
    .filter((r) => r.some(Boolean))
    .map((r) => Object.fromEntries(used.map((c, i) => [names[i]!, r[c] ?? ''])));
  return { names, rows };
}

type Table = { names: string[]; rows: Record<string, string>[] };

/** What an edit changed, short enough for the activity log: old and new value for the first few cells. */
export function describeTableEdit(before: Table, after: Table, show = 3): string {
  const parts: string[] = [];
  const added = after.names.filter((n) => !before.names.includes(n));
  const removed = before.names.filter((n) => !after.names.includes(n));
  if (added.length) parts.push(`columns added: ${added.join(' / ')}`);
  if (removed.length) parts.push(`columns removed: ${removed.join(' / ')}`);
  if (before.rows.length !== after.rows.length) parts.push(`${before.rows.length} → ${after.rows.length} rows`);
  const cells: string[] = [];
  for (let i = 0; i < Math.min(before.rows.length, after.rows.length); i++) {
    for (const name of after.names) {
      if (added.includes(name)) continue;
      const was = before.rows[i]![name] ?? '';
      const now = after.rows[i]![name] ?? '';
      if (was !== now) cells.push(`${name} row ${i + 1}: ${was || 'blank'} → ${now || 'blank'}`);
    }
  }
  parts.push(...cells.slice(0, show));
  if (cells.length > show) parts.push(`${cells.length - show} more cells`);
  if (!parts.length && before.names.join('\n') !== after.names.join('\n')) parts.push('columns reordered');
  return parts.join('; ');
}
