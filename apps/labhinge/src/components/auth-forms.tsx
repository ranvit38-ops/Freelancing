'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef } from 'react';
import { SavePasswordFlag, markPasswordSignIn, useLastSignIn, withPasswordSave } from './remember-sign-in';
import { Field, FormError, Input } from './ui';
import { SubmitButton } from './submit-button';
import {
  joinLabAction,
  loginAction,
  requestPasswordResetAction,
  resetPasswordAction,
  signupAction,
} from '@/server/actions/auth';
import { noState } from '@/server/actions/types';

// Signing in or up offers the password to the browser's password manager first.
const loginWithSave = withPasswordSave(loginAction);
const signupWithSave = withPasswordSave(signupAction);

/**
 * React empties a form after every submit, failed ones included, so a wrong
 * password used to wipe the email too and the retry went out blank. This puts
 * back what was typed once the answer arrives. Passwords are never kept.
 */
function useKeepTyped(state: unknown) {
  const form = useRef<HTMLFormElement>(null);
  const typed = useRef<[string, string | boolean][]>([]);
  useEffect(() => {
    for (const [name, value] of typed.current) {
      const el = form.current?.elements.namedItem(name);
      if (!(el instanceof HTMLInputElement)) continue;
      if (el.type === 'checkbox') el.checked = value as boolean;
      else if (!el.value) el.value = value as string;
    }
  }, [state]);
  const remember = () => {
    typed.current = [...(form.current?.querySelectorAll('input') ?? [])]
      .filter((i) => i.name && i.type !== 'password' && i.type !== 'hidden')
      .map((i) => [i.name, i.type === 'checkbox' ? i.checked : i.value]);
  };
  return { formRef: form, remember };
}

export function LoginForm({ inviteToken, joinCode, next }: { inviteToken?: string; joinCode?: string; next?: string }) {
  const [state, action] = useActionState(loginWithSave, noState);
  const { formRef, remember: rememberTyped } = useKeepTyped(state);
  const last = useLastSignIn();
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  // Remembered from last time on this browser: fill the address, put the
  // cursor on the password, where the browser's saved one drops in.
  useEffect(() => {
    if (!last || !email.current || email.current.value) return;
    email.current.value = last.email;
    password.current?.focus();
  }, [last]);
  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={() => {
        rememberTyped();
        markPasswordSignIn(email.current?.value ?? '');
      }}
      className="space-y-4"
    >
      <SavePasswordFlag />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {inviteToken ? <input type="hidden" name="inviteToken" value={inviteToken} /> : null}
      {joinCode ? <input type="hidden" name="joinCode" value={joinCode} /> : null}
      <FormError>{state.error}</FormError>
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input ref={email} id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
        <Input ref={password} id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton className="w-full" pendingLabel="Logging in…">
        Log in
      </SubmitButton>
      <p className="text-center text-sm text-muted">
        <Link href="/forgot-password" className="underline underline-offset-2 hover:text-fg">
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({
  inviteToken,
  invitedEmail,
  joinCode,
}: {
  inviteToken?: string;
  invitedEmail?: string;
  joinCode?: string;
}) {
  const [state, action] = useActionState(signupWithSave, noState);
  const { formRef, remember: rememberTyped } = useKeepTyped(state);
  // Either one means they are joining a lab that already exists, so the form
  // must not ask them to name one.
  const joining = Boolean(inviteToken || joinCode);
  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={(e) => {
        rememberTyped();
        markPasswordSignIn((e.currentTarget.elements.namedItem('email') as HTMLInputElement).value);
      }}
      className="space-y-4"
    >
      <SavePasswordFlag />
      {inviteToken ? <input type="hidden" name="inviteToken" value={inviteToken} /> : null}
      {joinCode ? <input type="hidden" name="joinCode" value={joinCode} /> : null}
      <FormError>{state.error}</FormError>
      <Field label="Your name" htmlFor="name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" autoComplete="name" required autoFocus />
      </Field>
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={invitedEmail}
          required
        />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        hint="At least 10 characters."
        error={state.fieldErrors?.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </Field>
      {/* Someone arriving on an invitation is joining a lab, not starting one.
          Asking them to name one produced a second, empty workspace that they
          then landed in, so they never saw the lab that invited them. */}
      {joining ? null : (
        <>
          <Field
            label="Lab or research group"
            htmlFor="workspaceName"
            hint="This becomes your workspace. Everyone you invite shares it."
            error={state.fieldErrors?.workspaceName}
          >
            <Input
              id="workspaceName"
              name="workspaceName"
              placeholder="Smith Environmental Research Lab"
              required
            />
          </Field>
          <Field
            label="Institution"
            htmlFor="institution"
            optional
            error={state.fieldErrors?.institution}
          >
            <Input id="institution" name="institution" placeholder="University of Somewhere" />
          </Field>
        </>
      )}
      <div>
        <label className="flex items-start gap-2 text-sm text-muted">
          <input id="agreeTerms" name="agreeTerms" type="checkbox" required className="mt-1" />
          <span>
            I agree to the{' '}
            <a href="/terms" target="_blank" className="underline underline-offset-2 hover:text-fg">
              Terms
            </a>{' '}
            and the{' '}
            <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-fg">
              Privacy statement
            </a>
            .
          </span>
        </label>
        {state.fieldErrors?.agreeTerms ? (
          <p className="mt-1 text-sm text-danger">{state.fieldErrors.agreeTerms}</p>
        ) : null}
      </div>
      <SubmitButton className="w-full" pendingLabel={joining ? 'Joining…' : 'Creating your lab…'}>
        {joining ? 'Join the lab' : 'Start a lab'}
      </SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, noState);
  if (state.ok) {
    return (
      <p className="rounded-lg border border-line bg-raised px-4 py-3 text-sm text-muted">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <FormError>{state.error}</FormError>
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <SubmitButton className="w-full" pendingLabel="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token, email = null }: { token: string; email?: string | null }) {
  const [state, action] = useActionState(resetPasswordAction, noState);
  if (state.ok) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-ok/25 bg-ok/5 px-4 py-3 text-sm text-ok">
          {state.message}
        </p>
        <Link href="/login" className="text-sm underline underline-offset-2">
          Go to login
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {/* Read-only, not hidden: password managers only pair a new password
          with an account they can see a username for. */}
      {email ? (
        <p className="text-sm text-muted">
          For{' '}
          <input
            readOnly
            name="username"
            autoComplete="username"
            value={email}
            aria-label="Account"
            className="w-auto border-0 bg-transparent p-0 font-medium text-fg"
            size={email.length}
          />
        </p>
      ) : null}
      <FormError>{state.error}</FormError>
      <Field
        label="New password"
        htmlFor="password"
        hint="At least 10 characters."
        error={state.fieldErrors?.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          autoFocus
        />
      </Field>
      <SubmitButton className="w-full" pendingLabel="Updating…">
        Set new password
      </SubmitButton>
    </form>
  );
}

/** The one button a signed-in person presses to join the lab a link named. */
export function JoinLabForm({
  joinCode,
  inviteToken,
  label,
}: {
  joinCode?: string;
  inviteToken?: string;
  label: string;
}) {
  const [state, action] = useActionState(joinLabAction, noState);
  return (
    <form action={action} className="space-y-3">
      {joinCode ? <input type="hidden" name="joinCode" value={joinCode} /> : null}
      {inviteToken ? <input type="hidden" name="inviteToken" value={inviteToken} /> : null}
      <FormError>{state.error}</FormError>
      <SubmitButton className="w-full" pendingLabel="Joining…">
        {label}
      </SubmitButton>
    </form>
  );
}
