import JSZip from 'jszip';

/**
 * Minimal .xlsx reader.
 *
 * An .xlsx is a zip of XML, and jszip is already here for PPTX export, so this
 * needs no spreadsheet library. It reads the first worksheet as a table of
 * strings, which is all the dataset layer wants, since it does its own type
 * detection and never trusts Excel's formatting.
 *
 * Deliberately not supported: formulas (the cached value is used), multiple
 * sheets (the first is read), merged cells, and dates are returned as Excel
 * serial numbers unless the file stores them as text.
 */

export class XlsxError extends Error {}

/** "A" → 0, "Z" → 25, "AA" → 26. */
export function columnIndex(reference: string): number {
  const letters = reference.match(/^[A-Z]+/)?.[0];
  if (!letters) throw new XlsxError(`Unreadable cell reference: ${reference}`);
  let index = 0;
  for (const char of letters) index = index * 26 + (char.charCodeAt(0) - 64);
  // Excel's last column is XFD. A made-up "ZZZZZZZ1" would ask for billions of empty cells.
  if (index > 16_384) throw new XlsxError(`Unreadable cell reference: ${reference.slice(0, 20)}`);
  return index - 1;
}

/**
 * Every <tag> in the text, in order: its attributes and what is inside it.
 *
 * Found by searching forward, never by a regular expression over the whole
 * document: on a file made of unclosed tags, those rescan the rest of the
 * file from every one, and a few kilobytes hold the server for minutes.
 */
export function elements(xml: string, tag: string): { attrs: string; inner: string }[] {
  const found: { attrs: string; inner: string }[] = [];
  const open = `<${tag}`;
  const close = `</${tag}>`;
  let at = xml.indexOf(open);
  while (at !== -1) {
    const from = at + open.length;
    // "<c" is also how "<col" starts.
    if (!/[\s/>]/.test(xml[from] ?? '')) {
      at = xml.indexOf(open, from);
      continue;
    }
    const end = xml.indexOf('>', from);
    if (end === -1) break;
    if (xml[end - 1] === '/') {
      found.push({ attrs: xml.slice(from, end - 1), inner: '' });
      at = xml.indexOf(open, end);
      continue;
    }
    const until = xml.indexOf(close, end);
    if (until === -1) break;
    found.push({ attrs: xml.slice(from, end), inner: xml.slice(end + 1, until) });
    at = xml.indexOf(open, until);
  }
  return found;
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
};

export function decodeXml(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (whole, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      return String.fromCodePoint(parseInt(code.slice(2), 16));
    }
    if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)));
    return ENTITIES[code] ?? whole;
  });
}

/** Concatenates the <t> runs inside one shared-string or inline-string node. */
function textOf(xml: string): string {
  return decodeXml(elements(xml, 't').map((t) => t.inner).join(''));
}

function sharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  return elements(xml, 'si').map((si) => textOf(si.inner));
}

/** Reads the first worksheet into a rectangular array of cell strings. */
export async function readXlsxGrid(data: Buffer): Promise<string[][]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new XlsxError('This file is not a readable .xlsx workbook.');
  }

  const sheetPath = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort()[0];
  if (!sheetPath) throw new XlsxError('No worksheet was found in this workbook.');

  const [sheetXml, sharedXml] = await Promise.all([
    zip.file(sheetPath)!.async('string'),
    zip.file('xl/sharedStrings.xml')?.async('string') ?? Promise.resolve(null),
  ]);
  const shared = sharedStrings(sharedXml);

  const grid: string[][] = [];
  for (const row of elements(sheetXml, 'row')) {
    const cells: string[] = [];
    for (const { attrs, inner } of elements(row.inner, 'c')) {
      const reference = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/t="([^"]+)"/)?.[1];

      const stored = elements(inner, 'v')[0]?.inner ?? '';

      let value = '';
      if (type === 's') {
        value = shared[Number(stored)] ?? '';
      } else if (type === 'inlineStr') {
        value = textOf(inner);
      } else {
        value = decodeXml(stored);
      }

      // Honour the cell reference so gaps become empty cells, not shifted ones.
      const target = reference ? columnIndex(reference) : cells.length;
      while (cells.length < target) cells.push('');
      cells[target] = value;
    }
    grid.push(cells);
  }

  // Pad every row to the widest, so callers can index by column safely.
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  return grid.map((row) => {
    while (row.length < width) row.push('');
    return row;
  });
}
