import { Card } from './ui';

/** Stands in for an AI feature while the site has no AI key. */
export function AiComingSoon({ what }: { what: string }) {
  return (
    <Card className="p-5 text-sm" data-ai-coming-soon>
      <h2 className="font-semibold tracking-tight">LabBot: coming soon</h2>
      <p className="mt-1 text-muted">{what} Everything else in Labhinge works without it.</p>
    </Card>
  );
}
