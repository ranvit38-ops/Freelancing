'use client';

import { useActionState } from 'react';
import { Field, FormError, Input } from './ui';
import { SubmitButton } from './submit-button';
import { startGroupChatAction } from '@/server/actions/chat';
import { noState } from '@/server/actions/types';

/** Pick people, name it, and the conversation opens: only they can read it. */
export function NewGroupChat({ people }: { people: { id: string; name: string }[] }) {
  const [state, action] = useActionState(startGroupChatAction, noState);
  if (people.length === 0) return null;
  return (
    <details className="group mt-3 rounded-lg border border-line" data-new-group>
      <summary className="cursor-pointer list-none px-3 py-1.5 text-sm font-medium text-accent hover:bg-raised [&::-webkit-details-marker]:hidden">
        + New group
      </summary>
      <form action={action} className="space-y-3 border-t border-line p-3">
        <FormError>{state.error}</FormError>
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-muted">Who is in it</legend>
          <div className="space-y-1">
            {people.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="people" value={p.id} className="h-4 w-4 accent-[rgb(var(--lf-accent))]" />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Name" htmlFor="group-name" optional error={state.fieldErrors?.name}>
          <Input id="group-name" name="name" maxLength={60} placeholder="confocal-team" />
        </Field>
        <p className="text-xs text-subtle">Only the people you pick can see it. Pick one person and no name for a direct message.</p>
        <SubmitButton className="w-full" pendingLabel="Starting…">
          Start
        </SubmitButton>
      </form>
    </details>
  );
}
