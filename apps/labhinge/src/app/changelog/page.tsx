import Link from 'next/link';
import { byMonth } from '@/lib/changelog';

export const metadata = {
  title: "What's new",
  description: 'What changed in Labhinge, newest first.',
  alternates: { canonical: '/changelog' },
};

/** Public: what changed, month by month, for labs deciding whether to try it and labs already in it. */
export default function ChangelogPage() {
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-2xl px-6 py-12 outline-none">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Labhinge
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">What&rsquo;s new</h1>
      <p className="mt-2 text-sm text-muted">What changed in Labhinge, newest first.</p>
      {byMonth().map(([month, entries]) => (
        <section key={month} aria-labelledby={`m-${month}`} className="mt-10">
          <h2 id={`m-${month}`} className="text-sm font-semibold text-accent">
            {month}
          </h2>
          <ol className="mt-3 space-y-5">
            {entries.map((e) => (
              <li key={`${e.date}-${e.title}`}>
                <article>
                  <h3 className="font-medium">{e.title}</h3>
                  <p className="mt-0.5 text-xs text-subtle">
                    <time dateTime={e.date}>
                      {new Date(`${e.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                    </time>
                  </p>
                  <p className="mt-1 text-sm leading-6 text-muted">{e.body}</p>
                </article>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}
