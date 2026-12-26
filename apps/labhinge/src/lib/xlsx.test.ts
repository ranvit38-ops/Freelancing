import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { extract } from '@/server/ai/file-text';
import { XlsxError, columnIndex, decodeXml, elements, readXlsxGrid } from './xlsx';

const fixture = (name: string) =>
  readFileSync(join(__dirname, '__fixtures__', name));

describe('columnIndex', () => {
  it('maps spreadsheet column letters to zero-based indexes', () => {
    expect(columnIndex('A1')).toBe(0);
    expect(columnIndex('Z9')).toBe(25);
    expect(columnIndex('AA1')).toBe(26);
    expect(columnIndex('AB100')).toBe(27);
  });

  it('rejects a reference with no column letters', () => {
    expect(() => columnIndex('12')).toThrow(XlsxError);
  });
});

describe('decodeXml', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeXml('a &amp; b &lt;c&gt; &#65; &#x42;')).toBe('a & b <c> A B');
  });
});

describe('readXlsxGrid', () => {
  it('reads a workbook written by a third-party writer', async () => {
    const grid = await readXlsxGrid(fixture('basic.xlsx'));
    expect(grid[0]).toEqual(['sample', 'conc_ppb', 'note']);
    expect(grid[1]).toEqual(['S-104', '12.5', 'ok']);
  });

  it('keeps an empty cell empty rather than shifting the row', async () => {
    const grid = await readXlsxGrid(fixture('basic.xlsx'));
    expect(grid[2]).toEqual(['S-105', '9.1', '']);
  });

  it('decodes escaped characters in shared strings', async () => {
    const grid = await readXlsxGrid(fixture('basic.xlsx'));
    expect(grid[3]?.[2]).toBe('below LOD & <check>');
  });

  it('preserves a gap in the middle of a row using the cell reference', async () => {
    const grid = await readXlsxGrid(fixture('gaps.xlsx'));
    expect(grid[0]).toEqual(['a', '', 'c']);
    expect(grid[1]).toEqual(['1', '', '3']);
  });

  it('pads every row to the same width', async () => {
    const grid = await readXlsxGrid(fixture('basic.xlsx'));
    const widths = new Set(grid.map((r) => r.length));
    expect(widths.size).toBe(1);
  });

  it('rejects a file that is not a workbook', async () => {
    await expect(readXlsxGrid(Buffer.from('not a zip'))).rejects.toBeInstanceOf(XlsxError);
  });
});

describe('hostile files', () => {
  const zipped = async (path: string, xml: string) => {
    const zip = new JSZip();
    zip.file(path, xml);
    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  };
  const sheet = (xml: string) => zipped('xl/worksheets/sheet1.xml', xml);
  const n = 200_000;

  // Each of these, a few kilobytes zipped, used to hold the server for minutes.
  it.each([
    ['<row'.repeat(n)],
    ['<row>'.repeat(n)],
    [`<row>${'<c '.repeat(n)}</row>`],
    [`<row>${'<c>'.repeat(n)}</row>`],
    [`<row><c t="inlineStr">${'<t>'.repeat(n)}</c></row>`],
  ])('are read in no time: %.30s', async (xml) => {
    const started = Date.now();
    await readXlsxGrid(await sheet(xml));
    await extract('a.docx', await zipped('word/document.xml', xml.replaceAll('<row', '<w:t ')));
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('cannot ask for a column Excel does not have', async () => {
    await expect(readXlsxGrid(await sheet('<row><c r="ZZZZZZZ1"><v>1</v></c></row>'))).rejects.toThrow(XlsxError);
    expect(columnIndex('XFD1')).toBe(16_383);
  });
});

it('elements reads attributes, self-closing tags, and not lookalikes', () => {
  expect(elements('<cols><col/></cols><c r="A1"/><c r="B1"><v>2</v></c>', 'c')).toEqual([
    { attrs: ' r="A1"', inner: '' },
    { attrs: ' r="B1"', inner: '<v>2</v>' },
  ]);
});
