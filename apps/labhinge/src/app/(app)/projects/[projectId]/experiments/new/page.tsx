import { notFound } from 'next/navigation';
import { labAiReady } from '@/server/ai/access';
import { NewExperiment } from '@/components/new-experiment';
import { PageHeader } from '@/components/ui';
import { NotFoundInWorkspaceError, requireSession } from '@/server/authz';
import {
  getProject,
  listExperiments,
  listProtocolVersionOptions,
  nextExperimentNumber,
} from '@/server/queries';

export const metadata = { title: 'New experiment' };
export const dynamic = 'force-dynamic';

export default async function NewExperimentPage(props: { params: Promise<{ projectId: string }> }) {
  const params = await props.params;
  const session = await requireSession();
  const aiReady = await labAiReady(session);
  try {
    const project = await getProject(session, params.projectId);
    const [protocolVersions, siblings, number] = await Promise.all([
      listProtocolVersionOptions(session),
      listExperiments(session, { projectId: project.id }),
      nextExperimentNumber(session, project.id),
    ]);

    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader
          eyebrow={project.name}
          title="New experiment"
          description={
            aiReady
              ? 'Say what you did in your own words, or drop your files, and Labhinge fills in the form for you to check. Everything except the name is optional either way.'
              : 'Type it in, or drop your data files and Labhinge fills in what it can read. Everything except the name is optional.'
          }
        />
        <NewExperiment
          projectId={project.id}
          projectName={project.name}
          nextNumber={number}
          protocolVersions={protocolVersions}
          aiConfigured={aiReady}
          siblingExperiments={siblings.map((e) => ({ id: e.id, number: e.number, title: e.title }))}
        />
      </div>
    );
  } catch (error) {
    if (error instanceof NotFoundInWorkspaceError) notFound();
    throw error;
  }
}
