import Link from 'next/link';
import { LogoMark } from '@/components/logo';
import { getSession } from '@/server/auth';
import { Badge, ButtonLink, Card, cx } from '@/components/ui';
import { PLANS, PLAN_ORDER, TRIAL_DAYS, formatLimitBytes, type PlanId } from '@/lib/plans';
import { PILOT_PLAN, pilotMode } from '@/lib/pilot';
import { WhyNotFree } from '@/components/why-not-free';

export const metadata = {
  title: 'Pricing',
  description: 'Labhinge is priced per lab, not per person. Free to try, no card required.',
  alternates: { canonical: '/pricing' },
};

const ROWS: { label: string; value: (id: PlanId) => string }[] = [
  { label: 'People', value: (id) => String(PLANS[id].seats) },
  {
    label: 'Projects',
    value: (id) => (PLANS[id].limits.projects === null ? 'Unlimited' : String(PLANS[id].limits.projects)),
  },
  {
    label: 'Experiments',
    value: (id) =>
      PLANS[id].limits.experiments === null ? 'Unlimited' : String(PLANS[id].limits.experiments),
  },
  { label: 'Uploads', value: (id) => formatLimitBytes(PLANS[id].limits.storageBytes) },
  {
    label: 'AI requests a month, when AI is on (unlimited with your own Claude key)',
    value: (id) => PLANS[id].limits.aiPerMonth.toLocaleString('en-US'),
  },
  { label: 'Compare experiments', value: (id) => (PLANS[id].limits.compare ? '✓' : 'No') },
  { label: 'Research memory', value: (id) => (PLANS[id].limits.researchMemory ? '✓' : 'No') },
  { label: 'PowerPoint updates', value: (id) => (PLANS[id].limits.pptxExport ? '✓' : 'No') },
  { label: 'PubMed grounding', value: (id) => (PLANS[id].limits.pubmed ? '✓' : 'No') },
  { label: 'Discussion', value: (id) => (PLANS[id].limits.discussion ? '✓' : 'No') },
  { label: 'Priority support', value: (id) => (PLANS[id].limits.prioritySupport ? '✓' : 'No') },
  { label: 'Invoice or PO billing', value: (id) => (PLANS[id].limits.invoiceBilling ? '✓' : 'No') },
];

export default async function PricingPage() {
  // Someone already signed in who picks a plan wants to pay, not to sign up
  // again. Sending them to /signup bounced them to the dashboard, which looked
  // like the button did nothing.
  const session = await getSession();
  const startHref = session ? '/billing' : '/signup';
  return (
    <div className="bg-bg">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            Labhinge
          </Link>
          <ButtonLink href={session ? '/dashboard' : '/signup'} size="sm">
            {session ? 'Open your lab' : 'Start free'}
          </ButtonLink>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-6 py-16 outline-none">
        {/* A lab invited to a free pilot clicks the link, lands here, and sees
            four prices. Without this line they conclude the pilot costs money,
            which is the opposite of what they were told. The prices stay
            visible on purpose: "would your lab pay for this" is unanswerable
            without a number attached to it. */}
        {pilotMode() ? (
          <div className="mb-8 rounded-lg border border-accent/25 bg-accent/5 px-5 py-4 text-sm leading-6 text-accent">
            <p className="font-medium">This is a free pilot. None of these prices apply to you.</p>
            <p className="mt-1">
              Every lab on this deployment gets the {PLANS[PILOT_PLAN].name} plan, the top one, for
              nothing. No card is asked for and nothing can be charged. The prices below are what
              Labhinge would cost if it were being sold, which is here so you can judge whether it
              would be worth it.
            </p>
          </div>
        ) : null}

        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Priced per lab, not per person.
          </h1>
          <p className="mt-4 text-lg leading-7 text-muted">
            A five-person lab pays $49 a month, whoever the five people are. Start free with three
            people and the whole product, no card required.
          </p>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-4">
          {PLAN_ORDER.map((id) => {
            const plan = PLANS[id];
            const highlight = id === 'lab';
            return (
              <Card
                key={id}
                className={cx('flex flex-col p-5', highlight && 'border-accent ring-1 ring-accent/25')}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-medium tracking-tight">{plan.name}</h2>
                  {highlight ? <Badge tone="accent">Recommended</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-muted">{plan.blurb}</p>
                <p className="mt-4">
                  <span className="text-3xl font-semibold tabular-nums tracking-tight">
                    ${plan.monthly}
                  </span>
                  <span className="text-sm text-muted">{plan.monthly === 0 ? '' : ' /month'}</span>
                </p>
                <p className="mt-1 text-xs text-subtle">
                  {plan.monthly === 0
                    ? `Free forever, for ${plan.seats} people.`
                    : `or $${plan.yearly}/year, two months free`}
                </p>
                <ul className="mt-4 flex-1 space-y-1.5 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <ButtonLink
                  href={plan.monthly === 0 ? (session ? '/dashboard' : '/signup') : startHref}
                  tone={highlight ? 'primary' : 'secondary'}
                  className="mt-5 w-full"
                >
                  {plan.monthly === 0
                    ? session
                      ? 'Open your lab'
                      : 'Start free'
                    : session
                      ? `Choose ${plan.name}`
                      : `Start with ${plan.name}`}
                </ButtonLink>
              </Card>
            );
          })}
        </div>

        <p className="mt-4 text-sm text-muted">
          Every plan has every feature, including the free one. What a plan buys is room: more
          people, more projects and runs, more storage, more AI requests. You will not discover
          three months in that the thing your lab relies on was behind a tier.
        </p>
        <p className="mt-2 text-sm text-muted">
          Each plan covers a fixed number of people, and the price you see is the price you pay.
          There is no per-person add-on to work out. A lab that grows past its plan moves up to the
          next one. Your first lab gets {TRIAL_DAYS} days of the Lab plan free, without a card, then moves to the
          free plan unless you choose one. Paid plans renew automatically until you cancel, which you can
          do any time from Billing.
        </p>

        <h2 className="mt-16 text-2xl font-semibold tracking-tight">Compare plans</h2>
        <Card tabIndex={0} role="region" aria-label="Compare plans" className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="sr-only">Feature comparison across Labhinge plans</caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="w-56 px-5 py-3 text-xs font-medium text-subtle">
                  Feature
                </th>
                {PLAN_ORDER.map((id) => (
                  <th key={id} scope="col" className="px-5 py-3 font-medium">
                    {PLANS[id].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="px-5 py-3 text-left font-medium">
                    {row.label}
                  </th>
                  {PLAN_ORDER.map((id) => (
                    <td key={id} className="px-5 py-3 tabular-nums">
                      {row.value(id)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <section id="why" className="mt-16 scroll-mt-16">
          <WhyNotFree />
        </section>

        <section className="mt-16 max-w-3xl">
          <h2 className="text-2xl font-semibold tracking-tight">Questions labs actually ask</h2>
          <dl className="mt-6 space-y-6">
            {[
              {
                q: 'What happens if we stop paying?',
                a: 'The lab becomes read-only. Every record, file and dataset stays exactly where it is and stays readable, nothing is ever deleted for non-payment. Start a plan again and you can write again.',
              },
              {
                q: 'Can we pay by invoice or purchase order?',
                a: 'Plans are paid by card through Stripe, monthly or yearly; your card details go to Stripe, never to us. If your department needs to pay an invoice or a purchase order instead, write to us before subscribing and we will arrange it.',
              },
              {
                q: 'Is our research data used to train models?',
                a: 'No. We never use your records to train models, and our AI provider\'s commercial terms do not allow it to train on what we send. When you use an AI feature, the parts of your records it needs are sent to answer it; the Privacy statement lists exactly what.',
              },
              {
                q: 'What counts as a person?',
                a: 'Anyone who can open the lab. An invitation you have sent but nobody has accepted counts toward the limit until it is accepted or revoked. When a lab needs more people than its plan covers, the next plan up is the way to get them.',
              },
            ].map((item) => (
              <div key={item.q}>
                <dt className="font-medium">{item.q}</dt>
                <dd className="mt-1.5 text-sm leading-6 text-muted">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Records stay yours. Nothing here is used to train models.</span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-subtle">
            <Link href="/terms" className="underline underline-offset-2 hover:text-fg">
              Terms
            </Link>
            <Link href="/privacy" className="underline underline-offset-2 hover:text-fg">
              Privacy
            </Link>
            <a href="/third-party-notices.txt" className="underline underline-offset-2 hover:text-fg">
              Open-source licences
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
