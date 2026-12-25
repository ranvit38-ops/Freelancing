import { openApiSpec } from '@/lib/openapi';
import { siteUrl } from '@/lib/site-url';

// The public address is set on the host, not at build.
export const dynamic = 'force-dynamic';

/** Public, and readable from any site: it describes the API and holds no lab's data. */
export function GET() {
  return Response.json(openApiSpec(siteUrl()), {
    headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' },
  });
}
