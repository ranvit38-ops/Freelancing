'use server';

import { revalidatePath } from 'next/cache';
import { randomBytes } from 'node:crypto';
import { requireSession } from '../authz';
import { blockedReason } from '../paywall';
import * as q from '../queries';
import type { ActionState } from './types';

/**
 * The lab calendar: group meetings, instrument bookings, deadlines that are
 * not a task. Anyone in the lab can add and remove, because a shared
 * calendar only one person may edit is a calendar nobody keeps up to date.
 */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The fields of an event form, checked. Shared by adding and editing. */
function readEvent(formData: FormData): { input: q.EventInput } | { state: ActionState } {
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return { state: { fieldErrors: { title: 'Say what is happening' } } };

  const onDate = String(formData.get('onDate') ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(onDate)) return { state: { fieldErrors: { onDate: 'Pick a date' } } };

  const atTime = String(formData.get('atTime') ?? '').trim();
  if (atTime && !TIME.test(atTime)) {
    return { state: { fieldErrors: { atTime: 'Use the time picker, or leave it empty for all day' } } };
  }
  const endTime = String(formData.get('endTime') ?? '').trim();
  if (endTime && (!TIME.test(endTime) || !atTime || endTime <= atTime)) {
    return { state: { fieldErrors: { endTime: atTime ? 'End after it starts' : 'Give a start time first' } } };
  }

  const notes = String(formData.get('notes') ?? '').trim();
  if (notes.length > 2000) return { state: { fieldErrors: { notes: 'Keep this under 2,000 characters' } } };
  return {
    input: {
      title: title.slice(0, 200),
      onDate,
      atTime: atTime || null,
      endTime: endTime || null,
      notes: notes || null,
    },
  };
}

export async function createEventAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const read = readEvent(formData);
  if ('state' in read) return read.state;
  await q.createEvent(session, read.input);
  revalidatePath('/calendar');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Added to the calendar.' };
}

export async function updateEventAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const read = readEvent(formData);
  if ('state' in read) return read.state;
  await q.updateEvent(session, String(formData.get('eventId') ?? ''), read.input);
  revalidatePath('/calendar');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Saved.' };
}

export async function deleteEventAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  await q.deleteEvent(session, String(formData.get('eventId') ?? ''));
  revalidatePath('/calendar');
  revalidatePath('/dashboard');
}

/**
 * Makes (or replaces) this person's private calendar address. Replacing it is
 * how a leaked link is shut off: every calendar holding the old one stops
 * receiving updates.
 */
export async function createCalendarLinkAction(): Promise<void> {
  const session = await requireSession();
  await q.setCalendarToken(session, randomBytes(24).toString('base64url'));
  revalidatePath('/calendar');
}
