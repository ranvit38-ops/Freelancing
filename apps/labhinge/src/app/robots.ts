import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

// Only the public marketing pages are worth indexing. Everything else is a
// signed-in lab's private record or an API, and a crawler gets a login wall.
// The styles and scripts are allowed because Google judges the page as drawn.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/$', '/pricing', '/about', '/contact', '/privacy', '/terms', '/guide', '/changelog', '/developers', '/llms.txt', '/openapi.json', '/sitemap.xml', '/signup', '/login', '/opengraph-image', '/icon', '/apple-icon', '/_next/static/', '/_next/image'],
      disallow: '/',
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
