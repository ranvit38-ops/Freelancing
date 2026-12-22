import Link from 'next/link';
import { cx } from './ui';

type Piece = 'projects' | 'protocols' | 'experiments';

const PIECES: { id: Piece; name: string; is: string; like: string; example: string; holds: string }[] = [
  {
    id: 'projects',
    name: 'Project',
    is: 'The study: one research question you are trying to answer.',
    like: 'The meal you are working toward.',
    example: '“Does membrane coating reduce fouling?”',
    holds: 'Its question and hypothesis, its files, and every experiment run toward it.',
  },
  {
    id: 'protocols',
    name: 'Protocol',
    is: 'A method, written once and reused: the steps, amounts and settings.',
    like: 'The recipe. Change it and it becomes version 2; old runs keep pointing at version 1.',
    example: '“Fouling test, 4 h crossflow, v3”',
    holds: 'The steps, its Word or PDF, photos, instrument settings and manuals.',
  },
  {
    id: 'experiments',
    name: 'Experiment',
    is: 'One run: a protocol actually done, on a date, by a person, inside a project.',
    like: 'One time you cooked the recipe, and what happened.',
    example: '“EXP-014: coated membrane, 25 °C, run by Maya on Dec 16”',
    holds: 'Conditions, samples and lots used, notes, raw data and results.',
  },
];

/**
 * The three things people mix up, said plainly in one place. Full on the
 * tutorial; compact on each list page, with the page they are on picked out.
 */
export function HowItFits({ current, compact = false }: { current?: Piece; compact?: boolean }) {
  if (compact) {
    return (
      <details className="group mb-5 rounded-xl border border-line bg-surface" data-how-it-fits>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
          <span className="font-medium">Project, protocol or experiment?</span>
          <span className="text-muted">
            {PIECES.find((p) => p.id === current)?.is}
          </span>
          <span className="ml-auto shrink-0 text-xs font-medium text-accent group-open:hidden">What is the difference?</span>
        </summary>
        <div className="border-t border-line p-4">
          <Grid current={current} />
        </div>
      </details>
    );
  }
  return <Grid current={current} />;
}

function Grid({ current }: { current?: Piece }) {
  return (
    <div>
      <ol className="grid gap-3 md:grid-cols-3">
        {PIECES.map((p) => (
          <li
            key={p.id}
            className={cx(
              'rounded-xl border p-4 text-sm',
              p.id === current ? 'border-accent bg-accent/5' : 'border-line bg-surface',
            )}
          >
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-base font-semibold">{p.name}</span>
              <Link href={`/${p.id}`} className="text-xs font-medium text-accent hover:underline">
                Open {p.name.toLowerCase()}s →
              </Link>
            </p>
            <p className="mt-1.5 font-medium">{p.is}</p>
            <p className="mt-1 text-muted">{p.like}</p>
            <p className="mt-2 text-xs text-muted">
              <span className="font-medium text-fg">Holds:</span> {p.holds}
            </p>
            <p className="mt-1 text-xs italic text-subtle">e.g. {p.example}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        <span className="font-medium text-fg">How they connect:</span> a project holds many experiments. Each
        experiment follows one protocol version. One protocol can be used by experiments in many projects. Write the
        method once as a protocol; record each time you do it as an experiment.
      </p>
    </div>
  );
}
