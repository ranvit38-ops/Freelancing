import { describe, expect, it } from 'vitest';
import { CHANGELOG, byMonth } from './changelog';

describe('changelog', () => {
  it('groups by month, newest first, and every entry is complete', () => {
    const months = byMonth([
      { date: '2026-10-30', title: 'a', body: 'x' },
      { date: '2026-11-24', title: 'b', body: 'y' },
      { date: '2026-11-02', title: 'c', body: 'z' },
    ]);
    expect(months.map(([m, items]) => [m, items.map((i) => i.title)])).toEqual([
      ['November 2026', ['b', 'c']],
      ['October 2026', ['a']],
    ]);
    for (const e of CHANGELOG) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.title.length).toBeGreaterThan(3);
      expect(e.body.length).toBeGreaterThan(20);
    }
  });
});
