import { describe, expect, it } from 'vitest';
import { describeTableEdit, gridToTable, pastedCells, placeCells } from './table-grid';

describe('pastedCells', () => {
  it('reads a block from Excel and leaves a single value to the browser', () => {
    expect(pastedCells('S1\t25\r\nS2\t30\r\n')).toEqual([['S1', '25'], ['S2', '30']]);
    expect(pastedCells('25.4')).toBeNull();
  });
});

describe('placeCells', () => {
  it('grows the grid and keeps what is around the pasted block', () => {
    expect(placeCells([['a', 'b'], ['1', '2']], 1, 1, [['9', '8'], ['7', '6']])).toEqual([
      ['a', 'b', ''],
      ['1', '9', '8'],
      ['', '7', '6'],
    ]);
  });
});

describe('gridToTable', () => {
  it('drops empty rows and columns', () => {
    expect(gridToTable([['Sample', 'Temp', ''], ['S1', '25', ''], ['', '', '']])).toEqual({
      names: ['Sample', 'Temp'],
      rows: [{ Sample: 'S1', Temp: '25' }],
    });
  });
  it('never loses a value to a missing or repeated column name', () => {
    const t = gridToTable([['Temp', 'Temp', '', 'Column 3'], ['1', '2', '3', '4']]);
    expect(new Set(t.names).size).toBe(4);
    expect(Object.values(t.rows[0]!)).toEqual(['1', '2', '3', '4']);
  });
});

describe('describeTableEdit', () => {
  const before = { names: ['S', 'T'], rows: [{ S: 'a', T: '1' }, { S: 'b', T: '2' }] };
  it('gives old and new values', () => {
    expect(describeTableEdit(before, { names: ['S', 'T'], rows: [{ S: 'a', T: '1.5' }, { S: 'b', T: '' }] })).toBe(
      'T row 1: 1 → 1.5; T row 2: 2 → blank',
    );
  });
  it('says nothing when nothing changed, and counts rows and columns', () => {
    expect(describeTableEdit(before, before)).toBe('');
    expect(describeTableEdit(before, { names: ['S', 'pH'], rows: [{ S: 'a', pH: '7' }] })).toBe(
      'columns added: pH; columns removed: T; 2 → 1 rows',
    );
  });
});
