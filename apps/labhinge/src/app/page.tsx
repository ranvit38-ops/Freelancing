import Image from 'next/image';
import Link from 'next/link';
import { LogoMark } from '@/components/logo';
import { ButtonLink } from '@/components/ui';
import { RunFigure } from '@/components/run-figure';
import { WhyNotFree } from '@/components/why-not-free';
import { aiConfigured } from '@/lib/env';
import { getSession } from '@/server/auth';

const steps = [
  {
    title: 'Record the run while it is fresh',
    body: 'Purpose, protocol version, conditions, where the raw data lives, and what happened at the bench. One screen, and only the name is required.',
    withAi: 'Describe it in your own words and the form fills itself in for you to check.',
    image: 'landing-record',
    alt: 'The form for recording an experiment in a demo lab',
  },
  {
    title: 'See exactly what changed',
    body: 'Put runs side by side. Every condition, protocol version and result that differs is marked, and anything nobody wrote down says so.',
    image: 'landing-compare',
    alt: 'Three runs compared side by side, with the fields that differ highlighted',
  },
  {
    title: 'Catch the gaps before they matter',
    body: 'Record check lists every run with something missing, by student. Fix it this week, not when a reviewer asks next year.',
    image: 'landing-check',
    alt: 'Record check listing what each run is still missing, grouped by researcher',
  },
];

export default async function LandingPage(props: { searchParams?: Promise<{ account?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await getSession();
  const primaryHref = session ? '/dashboard' : '/signup';
  const primaryLabel = session ? 'Open your lab' : 'Start a lab';

  return (
    <div className="bg-bg">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            Labhinge
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link
              href="#how-it-works"
              className="hidden rounded-lg px-3 py-1.5 text-muted hover:bg-raised hover:text-fg sm:block"
            >
              How it works
            </Link>
            <Link
              href="#why"
              className="hidden rounded-lg px-3 py-1.5 text-muted hover:bg-raised hover:text-fg sm:block"
            >
              Why not Drive
            </Link>
            <Link href="/guide" className="hidden rounded-lg px-3 py-1.5 text-muted hover:bg-raised hover:text-fg sm:block">
              Tutorial
            </Link>
            <Link href="/pricing" className="rounded-lg px-3 py-1.5 text-muted hover:bg-raised hover:text-fg">
              Pricing
            </Link>
            {session ? null : (
              <Link href="/login" className="whitespace-nowrap rounded-lg px-3 py-1.5 text-muted hover:bg-raised hover:text-fg">
                Log in
              </Link>
            )}
            <ButtonLink href={primaryHref} size="sm" className="ml-1 whitespace-nowrap">
              {primaryLabel}
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="outline-none">
        {searchParams?.account === 'deleted' ? (
          <p role="status" className="mx-auto mt-4 max-w-3xl rounded-lg border border-line bg-raised px-4 py-2 text-center text-sm text-muted">
            Your account has been deleted. Thank you for trying Labhinge.
          </p>
        ) : null}
        {/* Hero */}
        <section className="overflow-hidden border-b border-line">
          <div className="mx-auto max-w-6xl px-6 pt-16 sm:pt-20">
            <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[1.25fr_1fr]">
              <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
                Know what your lab recorded, and what it left out.
              </h1>
              <div>
                <p className="text-lg leading-7 text-muted">
                  Students record each run in one place. You see whose records are thin and who has gone quiet,
                  without opening a single file.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <ButtonLink href={primaryHref}>{primaryLabel}</ButtonLink>
                  <ButtonLink href="/guide" tone="secondary">
                    See the tutorial
                  </ButtonLink>
                </div>
                {session ? null : (
                  <p className="mt-4 text-sm text-muted">
                    Your lab already uses Labhinge?{' '}
                    <Link href="/signup#signup-join" className="font-medium text-fg underline underline-offset-2">
                      Join it with the link they sent you
                    </Link>
                  </p>
                )}
              </div>
            </div>
            <Image
              src="/guide/landing-home.jpg"
              alt="Home in a demo lab: a table of who recorded what this week and how many records need filling in"
              width={1280}
              height={640}
              unoptimized
              priority
              className="mt-12 h-auto w-full rounded-t-lg border border-b-0 border-line shadow-pop"
            />
          </div>
        </section>

        {/* The problem */}
        <section className="border-b border-line bg-surface">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
            <div>
              <h2 className="text-3xl font-semibold leading-tight tracking-tight">
                What changed between run 12 and run 13?
              </h2>
              <p className="mt-4 leading-7 text-muted">
                Here, only the temperature. In most labs that answer is split between a notebook, an instrument
                export and a file called <span className="whitespace-nowrap font-mono text-sm text-fg">final_v3_REAL.xlsx</span>.
                Six months later it costs an afternoon, and often nobody wrote it down.
              </p>
            </div>
            <RunFigure />
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-16 px-6 py-20">
          <h2 className="text-3xl font-semibold tracking-tight">How Labhinge works</h2>
          <ol className="mt-10">
            {steps.map((step) => (
              <li key={step.title} className="grid gap-x-12 gap-y-5 border-t border-line py-10 lg:grid-cols-[1fr_2fr]">
                <div>
                  <h3 className="text-xl font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-3 leading-7 text-muted">
                    {step.body}
                    {step.withAi && aiConfigured() ? ` ${step.withAi}` : null}
                  </p>
                </div>
                <Image
                  src={`/guide/${step.image}.jpg`}
                  alt={step.alt}
                  width={1040}
                  height={650}
                  unoptimized
                  loading="lazy"
                  className="h-auto w-full rounded-lg border border-line shadow-card"
                />
              </li>
            ))}
          </ol>
          <p className="border-t border-line pt-6 text-muted">
            Then turn the runs you pick into a research update and export it as PowerPoint for group meeting.
          </p>
        </section>

        {/* Why pay */}
        <section id="why" className="scroll-mt-16 border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <WhyNotFree />
          </div>
        </section>

        {/* Trust */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">
                {aiConfigured() ? <>What the AI does, and what it doesn&rsquo;t</> : <>Coming soon: what the AI will do, and what it won&rsquo;t</>}
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted">
                Labhinge structures your record and helps you read it. It does not decide what your
                results mean.
              </p>
            </div>
            <dl className="grid gap-5 sm:grid-cols-2">
              {[
                {
                  t: 'It does not interpret your results',
                  d: 'It summarises what is documented and asks questions. Interpretation is yours.',
                },
                {
                  t: 'It shows where every answer came from',
                  d: 'Answers list the records they drew on. Click through and check.',
                },
                {
                  t: 'It says what is missing',
                  d: 'Observations, inferences and suggestions are labelled separately, and missing information is named as missing.',
                },
                {
                  t: 'It does not train on your records',
                  d: 'We never use your records to train models, and our AI provider\'s terms do not allow it either.',
                },
              ].map((item) => (
                <div key={item.t}>
                  <dt className="text-sm font-medium">{item.t}</dt>
                  <dd className="mt-1.5 text-sm leading-6 text-muted">{item.d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-accent text-accent-fg">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-6 py-16 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">
                Start with one project and one experiment.
              </h2>
              <p className="mt-1.5">
                Create a workspace for your lab. It takes about a minute.
              </p>
            </div>
            <ButtonLink href={primaryHref} tone="secondary">{primaryLabel}</ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Labhinge. A research workflow system for labs.</span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-subtle">
            <Link href="/terms" className="underline underline-offset-2 hover:text-fg">
              Terms
            </Link>
            <Link href="/privacy" className="underline underline-offset-2 hover:text-fg">
              Privacy
            </Link>
            <Link href="/pricing" className="underline underline-offset-2 hover:text-fg">
              Pricing
            </Link>
            <Link href="/changelog" className="underline underline-offset-2 hover:text-fg">
              What&rsquo;s new
            </Link>
            <a href="/third-party-notices.txt" className="underline underline-offset-2 hover:text-fg">
              Open-source licences
            </a>
            <span>Records stay yours. Nothing here is used to train models.</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
