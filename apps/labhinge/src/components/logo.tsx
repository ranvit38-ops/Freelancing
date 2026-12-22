/** The mark: an L whose corner is a hinge pin. Same drawing as app/icon.svg. */
export function LogoMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="7" className="fill-accent" />
      <g fill="none" strokeWidth="3.4" strokeLinecap="round" className="stroke-accent-fg">
        <path d="M11 7v10.5M15.5 22H24" />
        <circle cx="11" cy="22" r="3.2" strokeWidth="2.6" />
      </g>
    </svg>
  );
}
