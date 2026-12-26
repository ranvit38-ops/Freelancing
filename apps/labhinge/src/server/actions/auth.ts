'use server';

import { LEGAL_EFFECTIVE } from '@/lib/legal';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { randomBytes, createHash } from 'node:crypto';
import { and, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import { db } from '@/db';
import { passwordResetTokens, sessions, users, workspaceMembers, workspaces } from '@/db/schema';
import { hashPassword, verifyPassword } from '@/lib/password';
import { normaliseEmail, slugify } from '@/lib/normalise';
import { isValidEmail, loginSchema, signupSchema } from '@/lib/validation';
import { joinByCode, joinRefusalMessage } from '../join';
import { TRIAL_DAYS } from '@/lib/plans';
import { isDisposableEmail } from '@/lib/trial-eligibility';
import { seedExampleProject } from '../example-project';
import { acceptInvite, compOwnerWorkspace, findInviteByToken, findWorkspaceByJoinCode, startTrial } from '../queries';
import { createSession, destroySession, getSession, markEmailVerified, selectWorkspace } from '../auth';
import { removeWorkspaceFiles } from '../storage';
import { emailProblem } from '../email-address';
import { googleConfigured, isOwnerEmail } from '../google';
import { joinedLabEmail, sendConfirmation, welcomeEmail } from '../account-emails';
import { MailNotConfiguredError, absoluteUrl, mailConfigured, publicBaseUrl, sendEmail } from '../mailer';
import { headers } from 'next/headers';
import { clientIp } from '@/lib/rate-limit';
import { rateLimit } from '@/server/limits';
import { fieldErrorsFrom, formObject, type ActionState } from './types';

/**
 * Credential endpoints are throttled. Without this, login is an unbounded
 * password oracle, and because scrypt is deliberately slow, that is a
 * denial-of-service surface as well as a brute-force one.
 *
 * Keyed on the account first, IP second. A university sits behind one NAT
 * address, so an IP-only limit would let ten wrong guesses lock out the whole
 * campus; the per-IP cap is therefore loose and only catches spraying across
 * many accounts.
 *
 * The IP is also the weakest key: it comes from a header the client can
 * partly write (see clientIp), so a bot can claim a new address per request.
 * Anything that sends email therefore has caps no address can dodge too: per
 * account per hour, so one inbox cannot be flooded with reset links, and
 * server-wide per hour, so a bot cannot mint labs and spend the sending
 * domain's reputation on welcome emails to strangers.
 */
async function throttle(
  bucket: string,
  {
    perAccount,
    perIp,
    account,
    perAccountHourly,
    serverHourly,
  }: {
    perAccount: number;
    perIp: number;
    account?: string;
    perAccountHourly?: number;
    serverHourly?: number;
  },
): Promise<ActionState | null> {
  const ip = clientIp(await headers());
  const hour = 3_600_000;
  const checks = (await Promise.all([
    account ? rateLimit(`${bucket}:acct:${account}`, { limit: perAccount, windowMs: 60_000 }) : null,
    account && perAccountHourly
      ? rateLimit(`${bucket}:acct-hour:${account}`, { limit: perAccountHourly, windowMs: hour })
      : null,
    rateLimit(`${bucket}:ip:${ip}`, { limit: perIp, windowMs: 60_000 }),
    serverHourly ? rateLimit(`${bucket}:all`, { limit: serverHourly, windowMs: hour }) : null,
  ])).filter(Boolean);

  const blocked = checks.find((c) => !c!.ok);
  if (!blocked) return null;
  const wait = blocked!.retryAfterSec;
  return {
    error: `Too many attempts. Try again in ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}.`,
  };
}

/** A new lab for an account that already existed: tell them where it is. */
function confirmJoined(email: string, name: string, labName: string) {
  sendConfirmation(email, '/start', (link) => joinedLabEmail({ name, labName, link }));
}

/** Computed once; its only job is to make an unknown-email login cost the same. */
const decoyHash = hashPassword('labhinge-decoy-password-never-matches');

export async function signupAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const attempted = normaliseEmail(String(formData.get('email') ?? ''));
  const limited = await throttle('signup', { perAccount: 5, perIp: 20, account: attempted, serverHourly: 60 });
  if (limited) return limited;

  const parsed = signupSchema.safeParse(formObject(formData));
  if (parsed.success && isDisposableEmail(parsed.data.email)) {
    // Throwaway inboxes exist to farm trials. Say so plainly rather than
    // failing in a way that looks like a bug.
    return {
      fieldErrors: {
        email: 'Use a permanent address. Temporary inboxes cannot receive an invitation or a password reset.',
      },
    };
  }
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const email = normaliseEmail(parsed.data.email);
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    return { fieldErrors: { email: 'An account with this email already exists' } };
  }
  const unreal = await emailProblem(email);
  if (unreal) return { fieldErrors: { email: unreal } };

  // An invite link may have carried them here; joining that workspace is then
  // the whole point, and creating a second empty one would be wrong.
  const inviteToken = String(formData.get('inviteToken') ?? '');
  const invite = inviteToken
    ? await findInviteByToken(createHash('sha256').update(inviteToken).digest('hex'))
    : null;

  // A shared join link does the same job as an invitation: it names the lab
  // this account belongs in, so no empty second one gets created. Checked
  // before the account exists, because refusing a full lab afterwards would
  // leave someone signed in with nowhere to be.
  const joinCode = String(formData.get('joinCode') ?? '');
  const joinTarget = !invite && joinCode ? await findWorkspaceByJoinCode(joinCode) : null;
  if (joinCode && !invite && !joinTarget) {
    return { error: 'That join link is not valid. Ask the lab for a new one.' };
  }

  // Only someone starting a lab names one. The invited get the lab they were
  // invited to, and the form does not ask them for a name it would discard.
  if (!invite && !joinTarget && !parsed.data.workspaceName) {
    return { fieldErrors: { workspaceName: 'Name your lab or research group' } };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  let workspaceIdCreated = '';
  const userId = await db.transaction(async (tx) => {
    // An invite is emailed to one address; arriving through it with that
    // same address proves the inbox. A password alone proves nothing.
    const provedInbox = Boolean(invite && normaliseEmail(invite.email) === email);
    const [user] = await tx
      .insert(users)
      .values({
        email,
        name: parsed.data.name,
        passwordHash,
        emailVerifiedAt: provedInbox ? new Date() : null,
        termsVersion: LEGAL_EFFECTIVE,
        termsAcceptedAt: new Date(),
      })
      .returning({ id: users.id });
    if (!user) throw new Error('Could not create the account');
    if (invite || joinTarget) return user.id;

    // Slug collisions are rare; a short suffix is cheaper than a retry loop.
    const workspaceName = parsed.data.workspaceName!;
    const slug = `${slugify(workspaceName)}-${randomBytes(3).toString('hex')}`;
    const [workspace] = await tx
      .insert(workspaces)
      .values({ name: workspaceName, slug, institution: parsed.data.institution })
      .returning({ id: workspaces.id });
    if (!workspace) throw new Error('Could not create the workspace');

    await tx
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId: user.id, role: 'owner' });
    workspaceIdCreated = workspace.id;
    return user.id;
  });

  let joined = false;
  if (invite) {
    await acceptInvite(invite.id, invite.workspaceId, userId, invite.role);
    await selectWorkspace(invite.workspaceId);
    joined = true;
  } else if (joinTarget) {
    const outcome = await joinByCode(joinCode, userId);
    const refusal = joinRefusalMessage(outcome);
    // The account exists by now, so a refusal has to leave them somewhere. The
    // login page with the reason beats a dead end on a form they just passed.
    if (refusal) return { error: refusal };
    await selectWorkspace(joinTarget.id);
    joined = true;
  } else {
    await startTrial(workspaceIdCreated, TRIAL_DAYS, parsed.data.email);
    // A worked example, so the first screen shows what the product is rather
    // than what it would look like if you had already used it for a month.
    // Failing here must not cost someone their account.
    try {
      await seedExampleProject(workspaceIdCreated, userId);
    } catch {
      // An empty workspace is a worse first run, not a broken one.
    }
  }
  const labName = invite?.workspaceName ?? joinTarget?.name ?? parsed.data.workspaceName ?? 'your lab';
  sendConfirmation(email, joined ? '/start' : '/dashboard', (link) =>
    welcomeEmail({ name: parsed.data.name, labName, joined, link }),
  );
  await createSession(userId);
  return signedIn(formData, joined ? '/start?joined=1' : '/dashboard');
}

/**
 * After a sign-in or sign-up. With the page's script running, the browser is
 * told where to go instead of being redirected, so it can first hand the
 * address and password to its password manager ("Save password?") while the
 * form is still on screen. Without script, an ordinary redirect.
 */
function signedIn(formData: FormData, to: string): ActionState {
  if (formData.get('savePassword') === '1') return { ok: true, redirectTo: to };
  redirect(to);
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const attempted = normaliseEmail(String(formData.get('email') ?? ''));
  // 10 a minute stops a burst; 30 an hour stops a slow, patient guesser.
  const limited = await throttle('login', { perAccount: 10, perAccountHourly: 30, perIp: 60, account: attempted });
  if (limited) return limited;

  const parsed = loginSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error.issues) };

  const email = normaliseEmail(parsed.data.email);
  const rows = await db
    .select({ id: users.id, name: users.name, passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  // Verify against a decoy hash when the account is unknown, so response time
  // does not reveal which addresses are registered.
  const user = rows[0];
  const ok = await verifyPassword(parsed.data.password, user?.passwordHash ?? (await decoyHash));
  // The same words for every failure, so they reveal nothing about which
  // addresses have accounts, but they name the two ways back in.
  if (!user || !ok) {
    return {
      error: googleConfigured()
        ? 'Email or password is incorrect. If you usually continue with Google, do that, or reset your password.'
        : 'Email or password is incorrect. If you have forgotten it, reset your password.',
    };
  }
  if (user.emailVerifiedAt && isOwnerEmail(email)) await compOwnerWorkspace(user.id);

  const membership = await db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, user.id))
    .limit(1);
  if (membership.length === 0 && !formData.get('inviteToken') && !formData.get('joinCode')) {
    return { error: 'This account is not a member of any lab. Ask a lab owner to invite you.' };
  }

  // Whichever lab the link named is the one they came to see, so that is where
  // they land, even if they already had a lab of their own.
  let joined = false;
  const inviteToken = String(formData.get('inviteToken') ?? '');
  if (inviteToken) {
    const invite = await findInviteByToken(
      createHash('sha256').update(inviteToken).digest('hex'),
    );
    if (invite) {
      await acceptInvite(invite.id, invite.workspaceId, user.id, invite.role);
      if (normaliseEmail(invite.email) === email) await markEmailVerified(user.id);
      await selectWorkspace(invite.workspaceId);
      joined = true;
      confirmJoined(email, user.name, invite.workspaceName);
    }
  }

  const joinCode = String(formData.get('joinCode') ?? '');
  if (joinCode) {
    const outcome = await joinByCode(joinCode, user.id);
    const refusal = joinRefusalMessage(outcome);
    if (refusal) return { error: refusal };
    if (outcome.status === 'joined' || outcome.status === 'already') {
      await selectWorkspace(outcome.workspaceId);
      joined = true;
    }
    if (outcome.status === 'joined') confirmJoined(email, user.name, outcome.workspaceName);
  }

  await createSession(user.id);
  // Back to where an emailed link was going. Only a path on this site: never
  // another host, so the login page cannot be used to send people elsewhere.
  const next = String(formData.get('next') ?? '');
  const safeNext = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/.test(next) ? next : null;
  return signedIn(formData, joined ? '/start?joined=1' : (safeNext ?? '/dashboard'));
}

/**
 * The Join button on the join page, for someone already signed in.
 *
 * A button rather than joining the moment the page renders: a page render
 * cannot switch which lab you are looking at, and a lab you did not see
 * yourself join is a lab you think you are not in. It also shows who you are
 * signed in as before anything happens, which matters on a shared computer.
 */
export async function joinLabAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const joinCode = String(formData.get('joinCode') ?? '');
  const inviteToken = String(formData.get('inviteToken') ?? '');
  if (!session) {
    redirect(joinCode ? `/join?code=${encodeURIComponent(joinCode)}` : `/join?token=${encodeURIComponent(inviteToken)}`);
  }

  if (inviteToken) {
    const invite = await findInviteByToken(createHash('sha256').update(inviteToken).digest('hex'));
    if (!invite) return { error: 'That invitation has already been used or has expired.' };
    await acceptInvite(invite.id, invite.workspaceId, session.userId, invite.role);
    if (normaliseEmail(invite.email) === normaliseEmail(session.userEmail)) await markEmailVerified(session.userId);
    await selectWorkspace(invite.workspaceId);
    confirmJoined(session.userEmail, session.userName, invite.workspaceName);
  } else {
    const outcome = await joinByCode(joinCode, session.userId);
    const refusal = joinRefusalMessage(outcome);
    if (refusal) return { error: refusal };
    if (outcome.status === 'joined' || outcome.status === 'already') await selectWorkspace(outcome.workspaceId);
    if (outcome.status === 'joined') confirmJoined(session.userEmail, session.userName, outcome.workspaceName);
  }
  revalidatePath('/', 'layout');
  redirect('/start?joined=1');
}

/** "Not you?" on the join page: sign out, then come straight back to the link. */
export async function switchAccountForJoinAction(formData: FormData) {
  await destroySession();
  const joinCode = String(formData.get('joinCode') ?? '');
  const inviteToken = String(formData.get('inviteToken') ?? '');
  redirect(
    joinCode
      ? `/join?code=${encodeURIComponent(joinCode)}&have=1`
      : `/join?token=${encodeURIComponent(inviteToken)}`,
  );
}

export async function logoutAction() {
  await destroySession();
  redirect('/');
}

/**
 * Always reports the same thing whether or not the address exists, so the form
 * cannot be used to enumerate accounts.
 *
 * When no email provider is configured the link is written to the server log
 * instead, and the caller is told plainly that delivery is unavailable.
 */
export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = normaliseEmail(String(formData.get('email') ?? ''));
  const limited = await throttle('reset', {
    perAccount: 5,
    perIp: 30,
    account: email,
    perAccountHourly: 5,
    serverHourly: 200,
  });
  if (limited) return limited;

  const confirmation = {
    ok: true as const,
    message: 'If an account exists for that address, a reset link is on its way.',
  };
  if (!isValidEmail(email)) return { fieldErrors: { email: 'Enter a valid email address' } };

  // Without email, the answer must not depend on whether the account exists,
  // or this form tells anyone which addresses are registered.
  const noMail = {
    ok: true as const,
    message:
      'Email is not set up on this site yet, so no message can be sent. Ask the person who runs Labhinge for a reset link: if that address has an account, it is in the server log.',
  };

  const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user) return mailConfigured() ? confirmation : noMail;

  const token = randomBytes(32).toString('base64url');
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  // The link is emailed, so it must be the configured address. Without one,
  // say so rather than throw: a crash here would read as "reset is broken"
  // to someone already locked out.
  if (process.env.NODE_ENV === 'production' && !publicBaseUrl()) {
    console.error('Password reset requested but NEXT_PUBLIC_APP_URL is not set, so no link can be sent.');
    return {
      error:
        'Password reset is not available on this deployment yet. Ask whoever runs your lab to contact the site owner.',
    };
  }
  const link = absoluteUrl(`/reset-password?token=${token}`);
  if (!mailConfigured()) {
    console.info(`[labhinge] email not configured, reset link for ${email}: ${link}`);
    return noMail;
  }

  try {
    await sendEmail({
      to: email,
      subject: 'Reset your Labhinge password',
      text: [
        'Someone asked to reset the password for your Labhinge account.',
        '',
        `Open this link to choose a new one (it expires in one hour):`,
        link,
        '',
        'If this was not you, you can ignore this message, because nothing has changed.',
      ].join('\n'),
    });
  } catch (error) {
    if (error instanceof MailNotConfiguredError) {
      console.info(`[labhinge] reset link for ${email}: ${link}`);
      return noMail;
    }
    // Never leak whether the address exists, even when sending fails.
    console.error('[labhinge] password reset email failed', error);
    return confirmation;
  }

  return confirmation;
}

export async function resetPasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const limited = await throttle('reset-confirm', { perAccount: 10, perIp: 40 });
  if (limited) return limited;

  const token = String(formData.get('token') ?? '');
  const password = String(formData.get('password') ?? '');
  if (password.length < 10) return { fieldErrors: { password: 'Use at least 10 characters' } };

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const rows = await db
    .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        gt(passwordResetTokens.expiresAt, new Date()),
        isNull(passwordResetTokens.usedAt),
      ),
    )
    .limit(1);

  const reset = rows[0];
  if (!reset) return { error: 'This reset link is invalid or has expired. Request a new one.' };

  // The link went to the inbox, so following it proves the address. And a
  // reset is what someone does when they think their account is not theirs
  // alone: every signed-in session ends, including any they did not start.
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, emailVerifiedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, reset.userId));
    await tx.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, reset.id));
    await tx.delete(sessions).where(eq(sessions.userId, reset.userId));
  });
  const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, reset.userId)).limit(1);
  if (owner && isOwnerEmail(owner.email)) await compOwnerWorkspace(reset.userId);

  return { ok: true, message: 'Password updated. You can log in now.' };
}

/**
 * Deletes the signed-in account.
 *
 * Labs where this is the only person go with it, records and files included.
 * Labs with other people stay: what this person recorded belongs to the lab
 * and remains there, unattributed. A lab never loses its last owner this way;
 * if this person is it, they are asked to hand over first.
 */
export async function deleteAccountAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session) redirect('/login');
  if (normaliseEmail(String(formData.get('confirm') ?? '')) !== normaliseEmail(session.userEmail)) {
    return { error: `Type your email address (${session.userEmail}) to confirm.` };
  }

  const mine = await db
    .select({ workspaceId: workspaceMembers.workspaceId, role: workspaceMembers.role, name: workspaces.name })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, session.userId));

  const soleMember: string[] = [];
  const needsHandover: string[] = [];
  for (const lab of mine) {
    const others = await db
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, lab.workspaceId), ne(workspaceMembers.userId, session.userId)));
    if (others.length === 0) soleMember.push(lab.workspaceId);
    else if (lab.role === 'owner' && !others.some((o) => o.role === 'owner')) needsHandover.push(lab.name);
  }
  if (needsHandover.length > 0) {
    return {
      error: `You are the only owner of ${needsHandover.join(', ')}. Make someone else an owner there first (Settings → People), then delete your account.`,
    };
  }

  await db.transaction(async (tx) => {
    if (soleMember.length > 0) await tx.delete(workspaces).where(inArray(workspaces.id, soleMember));
    await tx.delete(users).where(eq(users.id, session.userId));
  });
  for (const id of soleMember) await removeWorkspaceFiles(id).catch(() => {});
  await destroySession();
  redirect('/?account=deleted');
}
