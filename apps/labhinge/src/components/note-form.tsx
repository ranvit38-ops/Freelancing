'use client';

import { FormError, Textarea } from './ui';
import { SubmitButton } from './submit-button';
import { useFormAction } from './keep-typed';
import { addNoteAction } from '@/server/actions/records';

/** Adds a note to the run's log. The box empties once the note is saved, and only then. */
export function NoteForm({ experimentId }: { experimentId: string }) {
  const [state, action] = useFormAction(addNoteAction);
  return (
    <form action={action} className="space-y-3 px-5 py-4">
      <input type="hidden" name="experimentId" value={experimentId} />
      <label htmlFor="note-body" className="sr-only">
        Add a note
      </label>
      <Textarea
        id="note-body"
        name="body"
        required
        placeholder="10:40 added 200 µL crystal violet to every well…"
      />
      <FormError>{state.error}</FormError>
      <SubmitButton tone="secondary" size="sm" pendingLabel="Adding…">
        Add note
      </SubmitButton>
    </form>
  );
}
