'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { dmKey, MAX_DM_PEOPLE } from '@/lib/dm';
import { requireSession, NotFoundInWorkspaceError } from '../authz';
import { blockedReason } from '../paywall';
import * as q from '../queries';
import type { ActionState } from './types';

/**
 * A conversation with chosen people. Two people is a direct message; more,
 * or any with a name, is a group that shows under Groups with that name.
 */
export async function startGroupChatAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const blocked = await blockedReason(session);
  if (blocked) return { error: blocked };
  const people = [...new Set(formData.getAll('people').map(String))].filter((id) => id !== session.userId);
  if (people.length === 0) return { error: 'Pick at least one person.' };
  if (people.length + 1 > MAX_DM_PEOPLE) return { error: `A group can have up to ${MAX_DM_PEOPLE} people, you included.` };
  const name = String(formData.get('name') ?? '')
    .trim()
    .replace(/^#+/, '')
    .slice(0, 60);
  const key = dmKey([session.userId, ...people]);
  if (people.length > 1 && !name) return { fieldErrors: { name: 'Name the group, e.g. confocal-team' } };
  try {
    if (name) await q.nameChatGroup(session, key, name);
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) return { error: 'Only people in this lab can be added.' };
    throw error;
  }
  revalidatePath('/chat');
  redirect(`/chat?dm=${encodeURIComponent(key)}`);
}
