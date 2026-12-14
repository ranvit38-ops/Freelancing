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

/** A ticked or empty box, for checklists in formatted text. */
export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.5" className={checked ? 'fill-accent stroke-accent' : 'stroke-subtle'} strokeWidth="1.5" />
      {checked ? <path d="m4.75 8.25 2.25 2.25 4.25-4.75" className="stroke-accent-fg" strokeWidth="1.75" /> : null}
    </svg>
  );
}
