import Link from 'next/link';

/** A short public page: a title, a line under it, and paragraphs. */
export function InfoPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-2xl px-6 py-12 outline-none">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Labhinge
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">{intro}</p>
      <div className="mt-8 space-y-7 text-sm leading-6 text-muted [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mb-2 [&_h2]:font-semibold [&_h2]:text-fg">
        {children}
      </div>
    </main>
  );
}
