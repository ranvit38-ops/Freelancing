import { RichText } from './rich-text';
import Link from 'next/link';
import { forwardRef } from 'react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';

/*
 * One small set of primitives shared by every screen. Kept in a single file on
 * purpose, a dozen one-component files buys nothing at this size.
 */

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

/* ── buttons & links ────────────────────────────────────────────────────── */

type ButtonTone = 'primary' | 'secondary' | 'ghost' | 'danger';

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium ' +
  'press disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap';

const buttonTone: Record<ButtonTone, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
  secondary: 'border border-line bg-surface text-fg hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-fg',
  danger: 'border border-line bg-surface text-danger hover:bg-danger/5',
};

const buttonSize = { sm: 'h-8 px-3', md: 'h-9 px-4' };

export function Button({
  tone = 'primary',
  size = 'md',
  className,
  ...props
}: ComponentProps<'button'> & { tone?: ButtonTone; size?: keyof typeof buttonSize }) {
  return (
    <button
      {...props}
      className={cx(buttonBase, buttonTone[tone], buttonSize[size], className)}
    />
  );
}

export function ButtonLink({
  tone = 'primary',
  size = 'md',
  className,
  ...props
}: ComponentProps<typeof Link> & { tone?: ButtonTone; size?: keyof typeof buttonSize }) {
  return (
    <Link {...props} className={cx(buttonBase, buttonTone[tone], buttonSize[size], className)} />
  );
}

/* ── small moving parts ─────────────────────────────────────────────────── */

/** A tick that draws itself. Purely visual; the control around it carries the state. */
export function Tick({ on }: { on: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" data-on={on} className="tick h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2.5 6.5 5 9l4.5-5.5" pathLength={1} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A whole number that rolls to its new value when it changes. The real one is there for screen readers. */
export function Count({ value }: { value: number }) {
  return (
    <span className="count" style={{ '--n': value } as CSSProperties}>
      <span className="sr-only">{value}</span>
    </span>
  );
}

/* ── surfaces ───────────────────────────────────────────────────────────── */

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={cx('rounded-xl border border-line bg-surface shadow-card', className)}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0 text-sm leading-5">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Where this page came from. Rendered as a back link above the title. */
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      {/* The title keeps a readable width; when the buttons do not fit
          beside it (LabBot open, three actions), they move underneath. */}
      <div className="min-w-0 sm:min-w-[16rem] sm:flex-1">
        {back ? (
          <Link
            href={back.href}
            className="mb-2 -ml-1 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-muted transition-colors hover:bg-raised hover:text-fg"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
              <path
                d="M10 3 5 8l5 5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {back.label}
          </Link>
        ) : null}
        {eyebrow ? (
          <div className="mb-1 text-xs font-semibold text-accent">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

/* ── form controls ──────────────────────────────────────────────────────── */

const fieldBase =
  'w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg ' +
  'placeholder:text-subtle focus:border-accent focus-visible:outline-none ' +
  'focus:ring-2 focus:ring-accent/25 disabled:bg-raised';

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} {...props} className={cx(fieldBase, 'h-9 py-0', className)} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} {...props} className={cx(fieldBase, 'min-h-[88px] leading-6', className)} />;
});

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select {...props} className={cx(fieldBase, 'h-9 py-0 pr-8', className)} />;
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  optional,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline gap-2 text-sm font-medium">
        {label}
        {optional ? <span className="text-xs font-normal text-subtle">optional</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-sm text-danger" role="alert" data-form-error="">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      data-form-error=""
      className="break-words rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-sm text-danger"
    >
      {children}
    </p>
  );
}

/* ── status & badges ────────────────────────────────────────────────────── */

const badgeTone = {
  neutral: 'border-line bg-raised text-muted',
  accent: 'border-accent/20 bg-accent-soft text-accent',
  ok: 'border-ok/20 bg-ok/10 text-ok',
  warn: 'border-warn/25 bg-warn/10 text-warn',
  danger: 'border-danger/20 bg-danger/10 text-danger',
};

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof badgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium',
        badgeTone[tone],
      )}
    >
      {children}
    </span>
  );
}

/* ── empty states ───────────────────────────────────────────────────────── */

/** Remove or close. Stroke icon, so it follows the text colour. */
export function XIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

/** A file attached to a message. Stroke icon, so it follows the text colour. */
export function PaperclipIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.5 7.5 8.2 12.8a3.5 3.5 0 0 1-5-5l5.6-5.6a2.3 2.3 0 0 1 3.3 3.3L6.5 11.1a1.2 1.2 0 0 1-1.7-1.7l5-5" />
    </svg>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="max-w-sm text-xs text-muted">{description}</p> : null}
      {action}
    </div>
  );
}

/* ── layout helpers ─────────────────────────────────────────────────────── */

export function DefinitionList({
  items,
}: {
  items: { term: ReactNode; value: ReactNode }[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((item, i) => (
        <div key={i}>
          <dt className="text-xs font-medium text-subtle">{item.term}</dt>
          <dd className="mt-1 text-sm">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Renders researcher-written prose with its line breaks intact. */
export function Prose({ text }: { text: string | null }) {
  if (!text?.trim()) return <span className="text-subtle">Not recorded</span>;
  return <RichText text={text} />;
}
