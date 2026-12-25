'use client';

import { useActionState, useEffect } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { tabIsStale } from '@/lib/stale-deploy';
import { noState, type ActionState } from '@/server/actions/types';

/**
 * useActionState for a form people type into. Two things it adds: a save that
 * never reached the server is an error in the form, not a crash page that takes
 * the text with it, and a refused field always says so at the top, because not
 * every field shows its own error.
 */
export function useFormAction(action: (prev: ActionState, data: FormData) => Promise<ActionState>) {
  return useActionState(async (prev: ActionState, data: FormData): Promise<ActionState> => {
    try {
      const result = await action(prev, data);
      if (!result?.fieldErrors || result.error) return result ?? noState;
      const fields = Object.entries(result.fieldErrors).map(([name, why]) => `${name.replace(/[A-Z]/g, ' $&').toLowerCase()}: ${why}`);
      return { ...result, error: `Not saved yet. ${fields.join('. ')}` };
    } catch (error) {
      // A redirect after a good save is thrown too.
      unstable_rethrow(error);
      console.warn(error);
      return {
        error: (await tabIsStale())
          ? 'Labhinge was updated while this page was open, so this was not saved. Copy what you typed, reload the page and paste it back.'
          : 'This may not have been saved. What you typed is still here: check your connection and try again.',
      };
    }
  }, noState);
}

/**
 * React empties a form after every submit, refused ones included. This stops
 * it while the form is showing an error, so the text is there to correct.
 */
export function KeepTyped() {
  useEffect(() => {
    const keep = (e: Event) => {
      if ((e.target as HTMLElement).querySelector('[data-form-error]')) e.preventDefault();
    };
    document.addEventListener('reset', keep, true);
    return () => document.removeEventListener('reset', keep, true);
  }, []);
  return null;
}
