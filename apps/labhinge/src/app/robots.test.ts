import { expect, it } from 'vitest';
import robots from './robots';
import sitemap from './sitemap';

it('lets a search engine read the sitemap and every page it lists', () => {
  const { allow } = robots().rules as { allow: string[] };
  const allowed = (path: string) => allow.some((rule) => (rule === '/$' ? path === '/' : path.startsWith(rule)));
  const blocked = ['/sitemap.xml', '/_next/static/x.css', ...sitemap().map((p) => new URL(p.url).pathname)].filter((p) => !allowed(p));
  expect(blocked).toEqual([]);
  expect(allowed('/dashboard')).toBe(false);
});
