'use client';

import { useOptimistic, useRef, useTransition } from 'react';
import { setTaskStatusAction } from '@/server/actions/tasks';
import { Tick, cx } from './ui';

/** Fired once a tick is saved, with null when it was taken back; UndoDone listens for it. */
export const TASK_DONE = 'labhinge:task-done';
export type DoneTask = { taskId: string; title: string; was: string };

/**
 * The one click that finishes a task.
 *
 * It ticks the moment it is pressed and saves behind it; the row moves to
 * Done when the save lands. It never locks while saving, so a slip of the
 * finger can be taken back straight away. Finishing a task used to be two
 * buttons (Start, then Done) and people stopped bothering.
 */
export function TaskCheck({ taskId, done, title, was = 'open' }: { taskId: string; done: boolean; title: string; was?: string }) {
  // Shows the click at once, and falls back to what is saved if saving fails.
  const [checked, setChecked] = useOptimistic(done);
  const [, startSaving] = useTransition();
  const wanted = useRef(done);

  function toggle() {
    const next = !checked;
    wanted.current = next;
    const form = new FormData();
    form.set('taskId', taskId);
    form.set('status', next ? 'done' : 'open');
    startSaving(async () => {
      setChecked(next);
      try {
        await setTaskStatusAction(form);
        // A second click while this one was saving has the last word.
        if (wanted.current === next) {
          window.dispatchEvent(new CustomEvent<DoneTask | null>(TASK_DONE, { detail: next ? { taskId, title, was } : null }));
        }
      } catch {
        // The box goes back to what is saved; the list still shows the truth.
      }
    });
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? `Reopen "${title}"` : `Mark "${title}" done`}
      title={checked ? 'Done. Click to reopen' : 'Mark done'}
      onClick={toggle}
      className={cx(
        'grid h-5 w-5 shrink-0 place-items-center rounded-full border-2',
        checked ? 'border-ok bg-ok text-accent-fg' : 'border-line hover:border-ok hover:bg-ok/10',
      )}
    >
      <Tick on={checked} />
    </button>
  );
}
