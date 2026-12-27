import { RememberSignedIn } from '@/components/remember-sign-in';
import { LogoMark } from '@/components/logo';
import Link from 'next/link';
import { labAiReady } from '@/server/ai/access';
import { NavList, type NavItem } from '@/components/nav';
import { Button } from '@/components/ui';
import { logoutAction } from '@/server/actions/auth';
import { switchWorkspaceAction } from '@/server/actions/workspace';
import { listMyWorkspaces } from '@/server/auth';
import { after } from 'next/server';
import { listDmThreads, listWorkspaceMembers, unreadNotificationCount } from '@/server/queries';
import { nudgeNotificationEmails } from '@/server/notify-email';
import { isOwner } from '@/server/owner';
import { ephemeralUploads, ephemeralUploadsWarning, pilotBanner, pilotMode } from '@/lib/pilot';
import { LabBotPanel } from '@/components/labbot-panel';
import { DictationDock } from '@/components/dictation-dock';
import { UndoDone } from '@/components/undo-done';
import { FormatBar } from '@/components/format-bar';
import { BackBar } from '@/components/back-bar';
import { KeepTyped } from '@/components/keep-typed';
import { requireSession } from '@/server/authz';
import { workspacePlan } from '@/server/paywall';

/**
 * The record first, in the order a lab sets it up: projects hold the
 * question and their files, protocols hold the method and its folder, and
 * every experiment is a run of a protocol inside a project. A first pilot
 * user got lost because Files and Chat sat above Projects; the extras now
 * sit in their own group below.
 */
const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Home' },
  { href: '/notifications', label: 'Notifications' },
  { href: '/start', label: 'Start here' },
  { href: '/projects', label: 'Projects' },
  { href: '/experiments', label: 'Experiments' },
  { href: '/protocols', label: 'Protocols' },
  { href: '/inventory', label: 'Materials' },
  { href: '/files', label: 'Files' },
  { href: '/team', label: 'People' },
];

const togetherItems: NavItem[] = [
  { href: '/tasks', label: 'Tasks' },
  { href: '/chat', label: 'Chat' },
  { href: '/calendar', label: 'Calendar' },
];

const footerItems: NavItem[] = [
  { href: '/guide', label: 'Tutorial' },
  { href: '/settings', label: 'Settings' },
  { href: '/billing', label: 'Billing' },
];

/**
 * During a pilot there is nothing to bill, so the same route asks the question
 * the pilot exists to answer instead. Renaming it matters: nobody clicks
 * "Billing" on a product they are being given for free.
 */
function navFor(pilot: boolean): NavItem[] {
  if (!pilot) return footerItems;
  return footerItems.map((item) =>
    item.href === '/billing' ? { ...item, label: 'What is it worth?' } : item,
  );
}
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  // Read access is never blocked, only writes. The banner says what applies.
  const { plan, writable, state } = await workspacePlan(session);
  const [myWorkspaces, dmThreads, members, unreadNotes] = await Promise.all([
    listMyWorkspaces(),
    listDmThreads(session),
    listWorkspaceMembers(session),
    unreadNotificationCount(session),
  ]);
  // Batched notification emails that are due go out after this page is sent,
  // so a deployment without a cron job still delivers them.
  after(() => nudgeNotificationEmails());

  // The owner link is added for the owner alone. Everyone else never sees the
  // route exists, and the page itself refuses them regardless of the nav.
  // Whoever runs the lab gets its activity log; members never see the link.
  const footer =
    session.role === 'member'
      ? navFor(pilotMode())
      : [{ href: '/activity', label: 'Activity' }, ...navFor(pilotMode())];
  const secondary = isOwner(session)
    ? [...footer, { href: '/owner', label: 'Owner' }]
    : footer;
  // Unread direct messages, including files shared with just you, show on
  // Chat: a share nobody notices is a share nobody opens.
  const unreadDms = dmThreads.filter((t) => t.unread).length;
  const items = navItems.map((item) =>
    item.href === '/notifications' && unreadNotes ? { ...item, badge: unreadNotes } : item,
  );
  const together = togetherItems.map((item) =>
    item.href === '/chat' && unreadDms ? { ...item, badge: unreadDms } : item,
  );

  // Only worth showing once a user actually belongs to more than one lab.
  const workspacePicker =
    myWorkspaces.length > 1 ? (
      <form action={switchWorkspaceAction} className="mt-3">
        <label htmlFor="workspace-switch" className="sr-only">
          Switch workspace
        </label>
        <select
          id="workspace-switch"
          name="workspaceId"
          defaultValue={session.workspaceId}
          className="h-8 w-full rounded-lg border border-line bg-surface px-2 text-xs"
        >
          {myWorkspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <Button type="submit" tone="ghost" size="sm" className="mt-1 w-full !justify-start px-2">
          Switch workspace
        </Button>
      </form>
    ) : (
      <p className="mt-3 truncate text-xs text-muted" title={session.workspaceName}>
        {session.workspaceName}
      </p>
    );

  const identity = (
    <div className="border-t border-line px-3 py-3">
      <p className="truncate px-3 text-sm font-medium">{session.userName}</p>
      <p className="truncate px-3 text-xs text-muted">{session.userEmail}</p>
      <form action={logoutAction} className="mt-2 px-1">
        <Button type="submit" tone="ghost" size="sm" className="w-full !justify-start !px-2">
          Log out
        </Button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-bg lg:flex-row">
      <KeepTyped />
      <RememberSignedIn email={session.userEmail} name={session.userName} />
      {/* Mobile: a native disclosure, so navigation works without client JS. */}
      <details className="group border-b border-line bg-surface lg:hidden">
        <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4">
          <span className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            Labhinge
          </span>
          <span className="ml-auto mr-3 flex items-center gap-1">
            {unreadNotes ? (
              <Link
                href="/notifications"
                className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-fg"
                aria-label={`${unreadNotes} unread notification${unreadNotes === 1 ? '' : 's'}`}
              >
                {unreadNotes}
              </Link>
            ) : null}
          </span>
          <span className="text-sm text-muted group-open:hidden">Menu</span>
          <span className="hidden text-sm text-muted group-open:inline">Close</span>
        </summary>
        <nav aria-label="Main" className="tabset px-3 pb-3 before:rounded-lg before:bg-accent-soft">
          <NavList items={items} />
          <p className="mt-3 border-t border-line px-3 pb-1 pt-3 text-xs font-medium text-subtle">
            Working together
          </p>
          <NavList items={together} />
          <NavList items={secondary} className="mt-3 border-t border-line pt-3" />
        </nav>
        {identity}
      </details>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-6 py-5">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            Labhinge
          </Link>
          {workspacePicker}
        </div>
        <nav aria-label="Main" className="tabset flex-1 overflow-y-auto px-3 before:rounded-lg before:bg-accent-soft">
          <NavList items={items} />
          <p className="mt-4 border-t border-line px-3 pb-1 pt-4 text-xs font-medium text-subtle">
            Working together
          </p>
          <NavList items={together} />
          <NavList items={secondary} className="mt-4 border-t border-line pt-4" />
        </nav>
        {identity}
      </aside>

      <main id="main" tabIndex={-1} data-app-main className="min-w-0 flex-1 outline-none">
        {pilotMode() ? (
          <div className="border-b border-line px-5 py-2 text-xs text-muted sm:px-8">
            {pilotBanner()}{' '}
            <Link href="/billing" className="font-medium text-accent underline underline-offset-2">
              Tell us what it is worth
            </Link>
          </div>
        ) : null}
        {ephemeralUploads() ? (
          <div className="border-b border-warn/25 bg-warn/5 px-5 py-2.5 text-sm text-warn sm:px-8">
            {ephemeralUploadsWarning()}
          </div>
        ) : null}
        {writable ? null : (
          <div className="border-b border-warn/25 bg-warn/5 px-5 py-3 text-sm text-warn sm:px-8">
            This workspace is read-only because its plan has ended. Nothing has been deleted.{' '}
            <Link href="/billing" className="font-medium underline underline-offset-2">
              Choose a plan
            </Link>{' '}
            to record again.
          </div>
        )}
        {writable && state?.status === 'trialing' && trialDaysLeft(state) !== null ? (
          <div
            className={`border-b px-5 py-2.5 text-sm sm:px-8 ${
              trialDaysLeft(state)! <= 3
                ? 'border-warn/25 bg-warn/5 text-warn'
                : 'border-line bg-raised text-muted'
            }`}
          >
            {trialDaysLeft(state)! <= 0
              ? 'Your trial has ended. This lab is on the free plan now.'
              : `${trialDaysLeft(state)} ${
                  trialDaysLeft(state) === 1 ? 'day' : 'days'
                } left in your trial. After that this lab moves to the free plan: 1 project, 10 experiments, and nothing is deleted.`}{' '}
            <Link href="/billing" className="font-medium underline underline-offset-2">
              See plans
            </Link>
          </div>
        ) : null}
        {plan === 'free' ? (
          <div className="border-b border-line bg-raised px-5 py-2 text-xs text-muted sm:px-8">
            Free plan: 1 project, 10 experiments, 5 LabBot questions a month.{' '}
            <Link href="/billing" className="underline underline-offset-2 hover:text-fg">
              See plans
            </Link>
          </div>
        ) : null}
        {/* Bottom padding clears the floating Ask LabBot button, so it never
            sits on top of the last row of a page. Chat fills the window and
            lifts the button above its message box instead. */}
        <div className="mx-auto max-w-6xl px-5 pb-24 pt-6 has-[[data-chat-room]]:pb-6 sm:px-8 sm:pt-8">
          <BackBar />
          {children}
        </div>
      </main>
      <DictationDock />
      <UndoDone />
      <FormatBar />
      <LabBotPanel
        configured={await labAiReady(session)}
        people={members.map((m) => ({ id: m.id, name: m.name ?? m.email, you: m.id === session.userId }))}
      />
    </div>
  );
}

/** Whole days remaining, or null when the trial has no end recorded. */
function trialDaysLeft(state: { trialEndsAt: Date | string | null }): number | null {
  if (!state.trialEndsAt) return null;
  return Math.ceil((new Date(state.trialEndsAt).getTime() - Date.now()) / 86_400_000);
}
