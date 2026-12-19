import { LockIcon } from './icons';
import Link from 'next/link';
import { Badge, EmptyState } from './ui';
import {
  experimentCode,
  experimentStatusLabel,
  experimentStatusTone,
  formatDate,
} from '@/lib/display';
import type { ExperimentStatus } from '@/db/schema';

export function StatusBadge({ status }: { status: ExperimentStatus }) {
  return <Badge tone={experimentStatusTone[status]}>{experimentStatusLabel[status]}</Badge>;
}

export type ExperimentRowData = {
  id: string;
  number: number;
  title: string;
  restricted?: boolean;
  status: ExperimentStatus;
  objective: string | null;
  performedOn: Date | string | null;
  projectId?: string | null;
  projectName?: string | null;
  protocolId?: string | null;
  protocolName?: string | null;
  protocolVersion?: number | null;
};

export function ExperimentList({
  experiments,
  showProject = false,
  empty,
}: {
  experiments: ExperimentRowData[];
  showProject?: boolean;
  empty?: React.ReactNode;
}) {
  if (experiments.length === 0) {
    return empty ?? <EmptyState title="No experiments yet." />;
  }
  return (
    <ul className="divide-y divide-line">
      {experiments.map((e) => (
        <li
          key={e.id}
          className="relative flex flex-col gap-1 px-5 py-3.5 transition-colors hover:bg-raised sm:flex-row sm:items-center sm:gap-4"
        >
          <span className="w-20 shrink-0 font-mono text-xs text-subtle">
            {experimentCode(e.number)}
          </span>
          <span className="min-w-0 flex-1">
            {/* Stretched link: the whole row opens the experiment, while the
                project and protocol below stay real links of their own. */}
            <Link
              href={`/experiments/${e.id}`}
              className="block truncate text-sm font-medium after:absolute after:inset-0 after:content-['']"
            >
              {e.restricted ? (
                <span title="Private: only some people can see it" className="mr-1 inline-flex align-[-2px] text-muted">
                  <LockIcon />
                  <span className="sr-only">Private: </span>
                </span>
              ) : null}
              {e.title}
            </Link>
            <span className="mt-0.5 block truncate text-xs text-muted">
              {showProject && e.projectName ? (
                <>
                  {e.projectId ? (
                    <Link href={`/projects/${e.projectId}`} data-row-project className="relative z-10 underline-offset-2 hover:underline">
                      {e.projectName}
                    </Link>
                  ) : (
                    e.projectName
                  )}
                  {' · '}
                </>
              ) : null}
              {e.protocolName ? (
                <>
                  {e.protocolId ? (
                    <Link href={`/protocols/${e.protocolId}`} data-row-protocol className="relative z-10 underline-offset-2 hover:underline">
                      {e.protocolName} v{e.protocolVersion ?? 'not recorded'}
                    </Link>
                  ) : (
                    `${e.protocolName} v${e.protocolVersion ?? 'not recorded'}`
                  )}
                  {e.objective ? ' · ' : null}
                </>
              ) : null}
              {e.objective || (showProject && e.projectName) || e.protocolName ? e.objective : 'No objective recorded'}
            </span>
          </span>
          <span className="shrink-0 text-xs text-subtle sm:w-24 sm:text-right">
            {formatDate(e.performedOn)}
          </span>
          <span className="shrink-0 sm:w-40 sm:text-right">
            <StatusBadge status={e.status} />
          </span>
        </li>
      ))}
    </ul>
  );
}
