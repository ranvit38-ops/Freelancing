import { NextResponse, type NextRequest } from 'next/server';
import { prefersMarkdown } from '@/lib/agent-markdown';

/**
 * Hands the requested address to the not-found page, which has no other way to
 * learn it. When a link points at a record in another of the person's labs,
 * that page offers to switch instead of only saying "not in this lab".
 *
 * Only on record pages, and the header is always overwritten here, never
 * taken from the request as sent.
 *
 * The front page also answers in Markdown when a program asks for it. Both
 * answers say Vary: Accept, so no cache hands one to someone who wanted the other.
 * (Outside Vercel, Next drops it from the HTML page, which is no-store anyway.)
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/') {
    return prefersMarkdown(request.headers.get('accept'))
      ? NextResponse.rewrite(new URL('/llms.txt', request.url))
      : NextResponse.next({ headers: { Vary: 'Accept' } });
  }
  const headers = new Headers(request.headers);
  headers.set('x-labhinge-path', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    '/',
    '/projects/:path+',
    '/experiments/:path+',
    '/protocols/:path+',
    '/samples/:path+',
    '/tasks/:path+',
    '/docs/:path+',
    '/datasets/:path+',
    '/updates/:path+',
    '/inventory/:path+',
  ],
};
