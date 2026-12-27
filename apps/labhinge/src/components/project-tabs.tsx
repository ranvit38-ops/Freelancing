'use client';

import { ViewTransition } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from './ui';

/** Sub-navigation inside a project. Kept flat, depth costs clicks. */
export function ProjectTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  const tabs = [
    { href: base, label: 'Overview' },
    { href: `${base}/timeline`, label: 'Timeline' },
    { href: `${base}/compare`, label: 'Compare' },
    { href: `${base}/memory`, label: 'Research memory' },
    { href: `${base}/updates`, label: 'Research updates' },
  ];

  const here = tabs.findIndex((tab) => tab.href === pathname);

  return (
    <ViewTransition name="project-tabs" share="stay" default="none">
      <nav aria-label="Project sections" className="mb-6 border-b border-line">
        <ul className="-mb-px flex gap-1 overflow-x-auto">
          {tabs.map((tab, i) => {
            const active = pathname === tab.href;
            return (
              <li key={tab.href} className="relative">
                <Link
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  transitionTypes={[i < here ? 'slide-back' : 'slide-forward']}
                  className={cx(
                    'block whitespace-nowrap px-3 py-2 text-sm transition-colors',
                    active
                      ? 'font-medium text-fg'
                      : 'text-muted hover:text-fg',
                  )}
                >
                  {tab.label}
                </Link>
                {active ? (
                  <ViewTransition name="project-tab" share="move" default="none">
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
                  </ViewTransition>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>
    </ViewTransition>
  );
}
