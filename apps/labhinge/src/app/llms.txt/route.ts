import { homeMarkdown, markdownResponse } from '@/lib/agent-markdown';
import { aiConfigured } from '@/lib/env';
import { siteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/** Also what the front page answers when Markdown is asked for: src/proxy.ts sends it here. */
export function GET() {
  return markdownResponse(homeMarkdown(siteUrl(), aiConfigured()));
}
