import { describe, expect, it } from 'vitest';
import { displayTime, fromMinutes, layOut, monthGrid, parseMonth, shiftDay, shiftMonth, toMinutes, weekOf } from './calendar';

describe('monthGrid', () => {
  it('covers whole weeks, Monday first, and nothing past the last week', () => {
    // September 2026: the 1st is a Tuesday and the 30th a Wednesday.
    const days = monthGrid({ year: 2026, month: 9 });
    expect(days[0]).toBe('2026-08-31'); // the Monday before
    expect(days.at(-1)).toBe('2026-10-04'); // the Sunday after
    expect(days.length % 7).toBe(0);
  });

  it('handles February in a leap year', () => {
    const days = monthGrid({ year: 2028, month: 2 });
    expect(days).toContain('2028-02-29');
    expect(days).not.toContain('2028-02-30');
  });
});

describe('shiftMonth', () => {
  it('crosses year boundaries in both directions', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });
});

describe('parseMonth', () => {
  it('reads YYYY-MM and falls back to today on anything else', () => {
    expect(parseMonth('2026-03', '2026-09-24')).toEqual({ year: 2026, month: 3 });
    expect(parseMonth('2026-13', '2026-09-24')).toEqual({ year: 2026, month: 9 });
    expect(parseMonth(undefined, '2026-09-24')).toEqual({ year: 2026, month: 9 });
  });
});

describe('displayTime', () => {
  it('shows twelve-hour time, and all day when there is none', () => {
    expect(displayTime('14:00')).toBe('2:00 PM');
    expect(displayTime('00:30')).toBe('12:30 AM');
    expect(displayTime('12:05')).toBe('12:05 PM');
    expect(displayTime(null)).toBe('All day');
  });
});

describe('week grid helpers', () => {
  it('finds the Monday-to-Sunday week and steps days across months', () => {
    expect(weekOf('2026-12-19')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(weekOf('2026-12-14')[0]).toBe('2026-12-14');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('converts times and clamps to the day', () => {
    expect(toMinutes('09:30')).toBe(570);
    expect(fromMinutes(570)).toBe('09:30');
    expect(fromMinutes(24 * 60)).toBe('23:59');
  });
  it('puts overlapping events side by side and separate ones full width', () => {
    const laid = layOut([
      { id: 'a', atTime: '09:00', endTime: '10:00' },
      { id: 'b', atTime: '09:30', endTime: '11:00' },
      { id: 'c', atTime: '12:00', endTime: null },
    ]);
    const by = Object.fromEntries(laid.map((x) => [x.id, x]));
    expect([by.a!.lane, by.b!.lane, by.a!.lanes, by.b!.lanes]).toEqual([0, 1, 2, 2]);
    expect([by.c!.lane, by.c!.lanes, by.c!.end - by.c!.start]).toEqual([0, 1, 60]);
  });
});
