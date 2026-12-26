/**
 * Small line icons, drawn to match PaperclipIcon: 16-unit grid, 1.5 stroke,
 * current colour. Decorative: whatever they stand for is said in text or an
 * aria-label beside them.
 */
type Props = { className?: string };
const base = (className = 'h-3.5 w-3.5') => ({
  'aria-hidden': true,
  viewBox: '0 0 16 16',
  className: `${className} shrink-0`,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export function LockIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <rect x="3.25" y="7" width="9.5" height="6.75" rx="1.5" />
      <path d="M5.5 7V5.25a2.5 2.5 0 0 1 5 0V7" />
    </svg>
  );
}

export function BulletListIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
      <circle cx="3" cy="4" r="0.6" fill="currentColor" />
      <circle cx="3" cy="8" r="0.6" fill="currentColor" />
      <circle cx="3" cy="12" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function NumberedListIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <path d="M7 4h6.5M7 8h6.5M7 12h6.5" />
      <path d="M2.5 3h1v3M2.5 6h2M2.5 9.75c0-.5.4-.75.9-.75s.9.3.9.8c0 .8-1.8 1.2-1.8 2.2h1.9" strokeWidth="1.1" />
    </svg>
  );
}

export function ChecklistIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <rect x="2" y="2.5" width="4" height="4" rx="0.8" />
      <path d="m2.9 4.5.8.8 1.4-1.5" strokeWidth="1.2" />
      <rect x="2" y="9.5" width="4" height="4" rx="0.8" />
      <path d="M8.5 4.5h5M8.5 11.5h5" />
    </svg>
  );
}

export function IndentIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <path d="M7 4h6.5M7 8h6.5M7 12h6.5M2.5 5.5 4.5 8l-2 2.5" />
    </svg>
  );
}

export function OutdentIcon({ className }: Props) {
  return (
    <svg {...base(className)}>
      <path d="M7 4h6.5M7 8h6.5M7 12h6.5M4.5 5.5 2.5 8l2 2.5" />
    </svg>
  );
}

/** One mark per section of the app, by address, so the sidebar can be scanned without reading it. */
const SECTIONS: Record<string, string> = {
  '/dashboard': 'M2.5 7.25 8 2.75l5.5 4.5v5.5a.75.75 0 0 1-.75.75H10v-3.5H6v3.5H3.25a.75.75 0 0 1-.75-.75z',
  '/notifications': 'M4.25 7a3.75 3.75 0 0 1 7.5 0c0 3 1.25 3.75 1.25 4.25H3C3 10.75 4.25 10 4.25 7zM6.75 13.5h2.5',
  '/start': 'M4 13.75V2.5M4 3.25h8l-1.75 2.75L12 8.75H4',
  '/projects': 'M2.25 4.25c0-.55.45-1 1-1h3l1.5 1.5h5c.55 0 1 .45 1 1v6c0 .55-.45 1-1 1h-9.5c-.55 0-1-.45-1-1z',
  '/experiments': 'M6.25 2.5h3.5M7 2.5v4L3.25 12.4c-.4.65.05 1.35.75 1.35h8c.7 0 1.15-.7.75-1.35L9 6.5v-4M5 10h6',
  '/protocols': 'M4 2.25h5.25L12.5 5.5v7.25a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V3.25M9 2.5v3.25h3.25M6 8.5h4M6 11h4',
  '/inventory': 'M2.75 5 8 2.25 13.25 5v6L8 13.75 2.75 11zM2.75 5 8 7.75 13.25 5M8 7.75v6',
  '/files': 'M13 7.5 8.1 12.4a3 3 0 0 1-4.25-4.25l5.3-5.3a2 2 0 0 1 2.85 2.85l-5.3 5.3a1 1 0 0 1-1.4-1.4L10 4.9',
  '/team': 'M6 7.5a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5zM1.75 13c0-2 1.9-3.25 4.25-3.25S10.25 11 10.25 13M10.75 7.25a2 2 0 1 0-.6-3.9M12 9.9c1.35.4 2.25 1.5 2.25 3.1',
  '/tasks': 'M3.75 2.75h8.5a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1zM5.5 8.25 7.25 10l3.25-4',
  '/chat': 'M3.25 3h9.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7.5l-3 2.5V11H3.25a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z',
  '/calendar': 'M3.25 3.5h9.5a1 1 0 0 1 1 1v7.75a1 1 0 0 1-1 1h-9.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1zM2.25 6.75h11.5M5.25 2v3M10.75 2v3',
  '/activity': 'M8 2.25a5.75 5.75 0 1 1 0 11.5 5.75 5.75 0 0 1 0-11.5zM8 5v3.25l2.25 1.25',
  '/guide': 'M8 4.25C6.75 3.25 5 2.9 2.5 3v9c2.5-.1 4.25.25 5.5 1.25M8 4.25C9.25 3.25 11 2.9 13.5 3v9c-2.5-.1-4.25.25-5.5 1.25M8 4.25v9',
  '/settings': 'M2.5 4.75h5.25M11.25 4.75h2.25M2.5 11.25h2.25M8.25 11.25h5.25M9.5 3a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM6.5 9.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5z',
  '/billing': 'M3 3.5h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM2 6.5h12M4.5 10H7',
  '/owner': 'M8 2.25 13 4v4c0 3-2.1 4.9-5 5.75C5.1 12.9 3 11 3 8V4z',
};

export function SectionIcon({ href, className = 'h-4 w-4' }: Props & { href: string }) {
  return (
    <svg {...base(className)} strokeWidth={1.4}>
      <path d={SECTIONS[href]} />
    </svg>
  );
}

/** A ticked or empty box, for checklists in formatted text. */
export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.5" className={checked ? 'fill-accent stroke-accent' : 'stroke-subtle'} strokeWidth="1.5" />
      {checked ? <path d="m4.75 8.25 2.25 2.25 4.25-4.75" className="stroke-accent-fg" strokeWidth="1.75" /> : null}
    </svg>
  );
}
