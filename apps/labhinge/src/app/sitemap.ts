import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';
import { CHANGELOG } from '@/lib/changelog';

// The public pages only, matching robots.ts. Read at request time because the
// site's address is set on the host.
export const dynamic = 'force-dynamic';

// Priority and pace by kind of page: the front door and pricing matter most;
// the guide and what's new change often; the legal pages rarely.
const PAGES: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' | 'yearly' }[] = [
  { path: '', priority: 1.0, changeFrequency: 'weekly' },
  { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/about', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/guide', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/changelog', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/developers', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/signup', priority: 0.6, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const updated = new Date(`${CHANGELOG[0]?.date ?? '2026-01-01'}T00:00:00Z`);
  return PAGES.map((p) => ({
    url: `${base}${p.path}`,
    lastModified: p.path === '/changelog' || p.path === '' ? updated : undefined,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
