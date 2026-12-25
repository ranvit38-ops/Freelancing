import { markdownResponse, notFoundMarkdown } from '@/lib/agent-markdown';
import { siteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/** The 404 for a client that asked for Markdown. next.config.mjs sends unmatched addresses here. */
export function GET() {
  return markdownResponse(notFoundMarkdown(siteUrl()), 404);
}
