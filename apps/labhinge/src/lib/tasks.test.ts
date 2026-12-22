import { describe, expect, it } from 'vitest';
import { byDeadline, dueLabel, progressByPerson } from './tasks';

describe('dueLabel', () => {
  const today = '2026-09-24'; // a Thursday

  it('puts overdue work in words, because that is the list people act on', () => {
    expect(dueLabel('2026-09-21', today)).toEqual({ text: '3 days overdue', tone: 'overdue' });
    expect(dueLabel('2026-09-23', today)).toEqual({ text: 'Due yesterday', tone: 'overdue' });
  });

  it('says today and tomorrow rather than a date', () => {
    expect(dueLabel('2026-09-24', today)).toEqual({ text: 'Due today', tone: 'soon' });
    expect(dueLabel('2026-09-25', today)).toEqual({ text: 'Due tomorrow', tone: 'soon' });
  });

  it('names the weekday within the week, and the date beyond it', () => {
    expect(dueLabel('2026-09-28', today)).toEqual({ text: 'Due Monday', tone: 'soon' });
    expect(dueLabel('2026-10-09', today)).toEqual({ text: 'Due Oct 9', tone: 'later' });
  });

  it('handles no deadline', () => {
    expect(dueLabel(null, today)).toEqual({ text: 'No deadline', tone: 'none' });
  });
});

describe('byDeadline', () => {
  it('orders soonest first and leaves undated work last', () => {
    const tasks = [{ dueOn: null }, { dueOn: '2026-10-01' }, { dueOn: '2026-09-20' }];
    expect(tasks.sort(byDeadline).map((t) => t.dueOn)).toEqual(['2026-09-20', '2026-10-01', null]);
  });
});

describe('progressByPerson', () => {
  it('counts each person, skips whole-lab tasks, and lists people with nothing', () => {
    const people = [
      { id: 'a', name: 'Ada' },
      { id: 'b', name: 'Ben' },
    ];
    const t = (assignedTo: string | null, status: string, dueOn: string | null = null, forEveryone = false) => ({
      assignedTo,
      status,
      dueOn,
      forEveryone,
    });
    const rows = progressByPerson(
      people,
      [t('a', 'open', '2026-09-01'), t('a', 'doing'), t('a', 'done', '2026-09-01'), t(null, 'open', null, true), t(null, 'open')],
      '2026-09-24',
    );
    expect(rows).toEqual([
      { id: 'a', name: 'Ada', open: 1, doing: 1, done: 1, overdue: 1 },
      { id: 'b', name: 'Ben', open: 0, doing: 0, done: 0, overdue: 0 },
    ]);
  });
});
