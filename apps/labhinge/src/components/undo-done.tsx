'use client';

import { useEffect, useState, useTransition } from 'react';
import { setTaskStatusAction } from '@/server/actions/tasks';
import { TASK_DONE, type DoneTask } from './task-check';
import { cx } from './ui';

/** For a few seconds after a task is ticked off, one click puts it back exactly as it was. */
export function UndoDone() {
  const [task, setTask] = useState<DoneTask | null>(null);
  const [open, setOpen] = useState(false);
  const [, startUndo] = useTransition();

  useEffect(() => {
    const show = (e: Event) => {
      const done = (e as CustomEvent<DoneTask | null>).detail;
      if (done) setTask(done);
      setOpen(Boolean(done));
    };
    window.addEventListener(TASK_DONE, show);
    return () => window.removeEventListener(TASK_DONE, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(false), 7000);
    return () => window.clearTimeout(timer);
  }, [open, task]);

  function undo() {
    if (!task) return;
    setOpen(false);
    const form = new FormData();
    form.set('taskId', task.taskId);
    form.set('status', task.was);
    startUndo(async () => {
      try {
        await setTaskStatusAction(form);
      } catch {
        // Not saved: offer it again rather than pretend it worked.
        setOpen(true);
      }
    });
  }

  return (
    <div
      role="status"
      className={cx(
        'fixed inset-x-0 bottom-20 z-30 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-line bg-surface py-2 pl-4 pr-2 text-sm shadow-pop',
        'transition-[opacity,transform,visibility] duration-200',
        open ? 'visible' : 'invisible translate-y-4 opacity-0',
      )}
    >
      <span className="truncate">Done: {task?.title}</span>
      <button type="button" onClick={undo} className="shrink-0 rounded-lg px-2.5 py-1 font-medium text-accent hover:bg-accent-soft">
        Undo
      </button>
    </div>
  );
}
