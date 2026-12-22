/**
 * Month arithmetic for the lab calendar, on YYYY-MM-DD strings.
 *
 * Kept in UTC and on plain date strings throughout: a lab meeting is on a day,
 * not at an instant, and doing this with local Date objects is how "Thursday"
 * turns into Wednesday for whoever is reading from another timezone.
 */

export type Month = { year: number; month: number }; // month is 1-12

export function parseMonth(value: string | undefined, fallback: string): Month {
  const m = (value ?? '').match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (m) return { year: Number(m[1]), month: Number(m[2]) };
  return { year: Number(fallback.slice(0, 4)), month: Number(fallback.slice(5, 7)) };
}

export function monthKey({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthName({ year, month }: Month): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Every day shown on the month's grid: whole weeks, Monday first, from the
 * week containing the 1st to the week containing the last day. Four to six
 * rows, never a trailing row of next month.
 */
export function monthGrid({ year, month }: Month): string[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));
  const start = new Date(first);
  start.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  const end = new Date(last);
  end.setUTCDate(last.getUTCDate() + (6 - ((last.getUTCDay() + 6) % 7)));

  const days: string[] = [];
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(iso(d));
  return days;
}

/** "2:00 PM" from "14:00", for display only; stored as written. */
export function displayTime(atTime: string | null): string {
  if (!atTime) return 'All day';
  const [h, m] = atTime.split(':').map(Number);
  const suffix = h! >= 12 ? 'PM' : 'AM';
  return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** The Monday-to-Sunday week holding a day. */
export function weekOf(day: string): string[] {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setUTCDate(d.getUTCDate() + i);
    return iso(x);
  });
}

export function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return iso(d);
}

/** Minutes since midnight from "HH:MM". */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
}

/** "HH:MM" from minutes since midnight, clamped to the day. */
export function fromMinutes(minutes: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Side-by-side lanes for one day's timed events, so overlapping ones share
 * the column instead of covering each other. Greedy: each event takes the
 * first lane free at its start; lanes is how many the busiest stretch needed.
 */
export function layOut<T extends { atTime: string; endTime: string | null }>(
  items: T[],
): Array<T & { lane: number; lanes: number; start: number; end: number }> {
  const sorted = items
    .map((item) => {
      const start = toMinutes(item.atTime);
      const end = item.endTime && toMinutes(item.endTime) > start ? toMinutes(item.endTime) : start + 60;
      return { ...item, start, end, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: typeof sorted = [];
  let group: typeof sorted = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) g.lanes = lanes;
    out.push(...group);
    group = [];
  };
  for (const item of sorted) {
    if (item.start >= groupEnd && group.length) close();
    const laneEnds: number[] = [];
    for (const g of group) laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? 0, g.end);
    let lane = 0;
    while (laneEnds[lane] !== undefined && laneEnds[lane]! > item.start) lane++;
    item.lane = lane;
    group.push(item);
    groupEnd = Math.max(groupEnd, item.end);
  }
  if (group.length) close();
  return out;
}
