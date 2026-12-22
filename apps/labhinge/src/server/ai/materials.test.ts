import { describe, expect, it } from 'vitest';
import { cleanMaterials } from './materials';

const row = (over: Record<string, string>) => ({
  name: '', category: '', supplier: '', catalogNumber: '', unit: '', storage: '', lotCode: '', quantity: '', expiresOn: '', notes: '', ...over,
});

describe('cleanMaterials', () => {
  it('keeps what was written and blanks what was not', () => {
    const { items } = cleanMaterials({
      items: [row({ name: '  Tris base ', supplier: 'Sigma', catalogNumber: 'T1503', unit: 'g', storage: 'Shelf 3', lotCode: 'SLCD1234', quantity: '1,000', expiresOn: '2027-06-30' })],
      unreadable: '',
    });
    expect(items).toEqual([
      { name: 'Tris base', category: null, supplier: 'Sigma', catalogNumber: 'T1503', unit: 'g', storage: 'Shelf 3', lotCode: 'SLCD1234', quantity: '1000', expiresOn: '2027-06-30', notes: null },
    ]);
  });
  it('drops nameless rows, repeats, made-up numbers and partial dates', () => {
    const { items } = cleanMaterials({
      items: [
        row({ name: '' }),
        row({ name: 'Anti-GFP', lotCode: 'A1', quantity: 'about 5', expiresOn: 'June 2027' }),
        row({ name: 'anti-gfp', lotCode: 'a1' }),
        row({ name: 'Anti-GFP', lotCode: 'B2' }),
      ],
      unreadable: 'Page 2 was blurry.',
    });
    expect(items.map((i) => [i.name, i.lotCode, i.quantity, i.expiresOn, i.unit])).toEqual([
      ['Anti-GFP', 'A1', null, null, 'unit'],
      ['Anti-GFP', 'B2', null, null, 'unit'],
    ]);
  });
  it('returns nothing for an answer of the wrong shape', () => {
    expect(cleanMaterials({ nope: true }).items).toEqual([]);
    expect(cleanMaterials(null).items).toEqual([]);
  });
});
