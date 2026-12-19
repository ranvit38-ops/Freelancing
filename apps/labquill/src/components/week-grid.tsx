'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { Field, FormError, Input, Textarea, cx } from './ui';
import { SubmitButton } from './submit-button';
import { displayTime, fromMinutes, layOut } from '@/lib/calendar';
import { createEventAction, deleteEventAction, updateEventAction } from '@/server/actions/calendar';
import { noState } from '@/server/actions/types';

export type GridEvent = {
  id: string;
  title: string;
  onDate: string;
  atTime: string | null;
  endTime: string | null;
  notes: string | null;
  who: string | null;
};

/** Things that sit in the all-day row: deadlines and runs link out. */
export type GridChip = { key: string; day: string; title: string; href: string; tone: 'warn' | 'teal' | 'done' };

type Draft = { id?: string; title: string; onDate: string; atTime: string; endTime: string; notes: string };

const HOUR = 48; // px per hour
const SNAP = 15; // minutes
const START_HOUR = 7; // scrolled to on load

const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * The lab's week on an hourly grid, the way Google Calendar works: drag down
 * a day to block out time and name it, click an event to change or remove it.
 * A click without a drag makes an hour. Times are the lab's local times as
 * typed, the same as the form beside it.
 */
export function WeekGrid({
  days,
  today,
  events,
  chips,
}: {
  days: string[];
  today: string;
  events: GridEvent[];
  chips: GridChip[];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ day: string; from: number; to: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = START_HOUR * HOUR;
    const tick = () => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    };
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);

  const minutesAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - rect.top) / HOUR) * 60;
    return Math.max(0, Math.min(24 * 60 - SNAP, Math.floor(raw / SNAP) * SNAP));
  };

  const open = (d: Draft) => {
    setDrag(null);
    setDraft(d);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      {/* Day headings, and the all-day row */}
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-line bg-raised text-xs">
        <div />
        {days.map((day) => (
          <div key={day} className="border-l border-line px-1.5 py-1.5">
            <button
              type="button"
              onClick={() => open({ title: '', onDate: day, atTime: '', endTime: '', notes: '' })}
              aria-label={`Add something on ${dayLabel(day)}`}
              className={cx(
                'rounded-md px-1.5 py-0.5 font-medium hover:bg-surface',
                day === today ? 'bg-accent text-accent-fg hover:bg-accent' : 'text-muted',
              )}
            >
              {dayLabel(day)}
            </button>
            <ul className="mt-1 space-y-0.5">
              {events
                .filter((e) => e.onDate === day && !e.atTime)
                .map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => open(toDraft(e))}
                      className="block w-full truncate rounded-md bg-accent/10 px-1.5 py-0.5 text-left text-[11px] font-medium text-accent hover:bg-accent/20"
                    >
                      {e.title}
                    </button>
                  </li>
                ))}
              {chips
                .filter((c) => c.day === day)
                .map((c) => (
                  <li key={c.key}>
                    <Link
                      href={c.href}
                      title={c.title}
                      className={cx(
                        'block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium hover:opacity-80',
                        c.tone === 'warn' && 'bg-warn/15 text-warn',
                        c.tone === 'teal' && 'bg-teal/15 text-fg',
                        c.tone === 'done' && 'bg-raised text-subtle line-through',
                      )}
                    >
                      {c.title}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>

      {/* The hours */}
      <div
        ref={scroller}
        className="max-h-[36rem] overflow-y-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        data-week-grid
        tabIndex={0}
        role="region"
        aria-label="Hours of the week. Scroll with the arrow keys; drag on a day to add an event."
      >
        <div className="relative grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]" style={{ height: HOUR * 24 }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-[10px] text-subtle"
                style={{ top: h * HOUR }}
              >
                {h === 0 ? '' : displayTime(fromMinutes(h * 60)).replace(':00', '')}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const laid = layOut(
              events.filter((e): e is GridEvent & { atTime: string } => e.onDate === day && Boolean(e.atTime)),
            );
            const ghost = drag?.day === day ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) + SNAP } : null;
            return (
              <div
                key={day}
                data-day={day}
                className="relative cursor-crosshair touch-none border-l border-line"
                style={{
                  backgroundImage: `linear-gradient(to bottom, rgb(var(--lf-line)) 1px, transparent 1px)`,
                  backgroundSize: `100% ${HOUR}px`,
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || e.target !== e.currentTarget) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const m = minutesAt(e);
                  setDrag({ day, from: m, to: m });
                }}
                onPointerMove={(e) => {
                  if (drag?.day !== day) return;
                  setDrag({ ...drag, to: minutesAt(e) });
                }}
                onPointerUp={() => {
                  if (drag?.day !== day) return;
                  const from = Math.min(drag.from, drag.to);
                  const to = Math.max(drag.from, drag.to) + SNAP;
                  // A click, not a drag: an hour, like Google Calendar.
                  const end = to - from <= SNAP ? from + 60 : to;
                  open({ title: '', onDate: day, atTime: fromMinutes(from), endTime: fromMinutes(Math.min(end, 24 * 60 - 1)), notes: '' });
                }}
                onPointerCancel={() => setDrag(null)}
              >
                {day === today && now !== null ? (
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-danger" style={{ top: (now / 60) * HOUR }} />
                ) : null}
                {laid.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => open(toDraft(e))}
                    title={`${e.title}${e.notes ? ` · ${e.notes}` : ''}`}
                    className="absolute overflow-hidden rounded-md border border-accent/30 bg-accent/15 px-1.5 py-0.5 text-left text-[11px] leading-tight text-fg hover:bg-accent/25"
                    style={{
                      top: (e.start / 60) * HOUR + 1,
                      height: Math.max(((e.end - e.start) / 60) * HOUR - 2, 18),
                      left: `calc(${(e.lane / e.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / e.lanes}% - 4px)`,
                    }}
                  >
                    <span className="block truncate font-medium">{e.title}</span>
                    <span className="block truncate text-muted">
                      {displayTime(e.atTime)}
                      {e.endTime ? ` – ${displayTime(e.endTime)}` : ''}
                    </span>
                  </button>
                ))}
                {ghost ? (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0.5 rounded-md bg-accent/30"
                    style={{ top: (ghost.from / 60) * HOUR, height: ((ghost.to - ghost.from) / 60) * HOUR }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {draft ? <EventDialog key={`${draft.id ?? 'new'}-${draft.onDate}-${draft.atTime}`} draft={draft} onClose={() => setDraft(null)} /> : null}
    </div>
  );
}

function toDraft(e: GridEvent): Draft {
  return {
    id: e.id,
    title: e.title,
    onDate: e.onDate,
    atTime: e.atTime ?? '',
    endTime: e.endTime ?? '',
    notes: e.notes ?? '',
  };
}

/** Name a new event or change one, in a modal the browser manages (Esc closes it). */
function EventDialog({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const editing = Boolean(draft.id);
  const [state, action] = useActionState(editing ? updateEventAction : createEventAction, noState);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="event-dialog-title"
      className="w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-fg shadow-xl backdrop:bg-black/30"
    >
      <form action={action} className="space-y-4 p-5">
        <h2 id="event-dialog-title" className="text-base font-semibold">
          {editing ? 'Edit event' : 'New event'}
        </h2>
        {draft.id ? <input type="hidden" name="eventId" value={draft.id} /> : null}
        <FormError>{state.error}</FormError>
        <Field label="What" htmlFor="dlg-title" error={state.fieldErrors?.title}>
          <Input id="dlg-title" name="title" required maxLength={200} defaultValue={draft.title} placeholder="Group meeting" autoFocus />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Day" htmlFor="dlg-date" error={state.fieldErrors?.onDate}>
            <Input id="dlg-date" name="onDate" type="date" required defaultValue={draft.onDate} />
          </Field>
          <Field label="Starts" htmlFor="dlg-start" optional error={state.fieldErrors?.atTime}>
            <Input id="dlg-start" name="atTime" type="time" step={900} defaultValue={draft.atTime} />
          </Field>
          <Field label="Ends" htmlFor="dlg-end" optional error={state.fieldErrors?.endTime}>
            <Input id="dlg-end" name="endTime" type="time" step={900} defaultValue={draft.endTime} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="dlg-notes" optional>
          <Textarea id="dlg-notes" name="notes" rows={2} defaultValue={draft.notes} placeholder="Room 204. Maya presents." />
        </Field>
        <div className="flex items-center justify-between gap-2">
          {editing ? (
            <button
              type="submit"
              formAction={async (fd) => {
                await deleteEventAction(fd);
                onClose();
              }}
              formNoValidate
              className="rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/10"
            >
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-line px-3 py-2 text-sm hover:bg-raised">
              Cancel
            </button>
            <SubmitButton pendingLabel="Saving…">{editing ? 'Save' : 'Add'}</SubmitButton>
          </div>
        </div>
      </form>
    </dialog>
  );
}
