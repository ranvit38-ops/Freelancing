import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const routes = readdirSync('src/app/api', { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('route.ts'));

describe('API errors', () => {
  it('finds the routes', () => expect(routes.length).toBeGreaterThan(15));

  // apiError adds the code and hint a program needs; a hand-built body has neither.
  it.each(routes)('%s builds errors with apiError', (path) => {
    expect(readFileSync(`src/app/api/${path}`, 'utf8')).not.toMatch(/\.json\(\s*\{\s*error\b/);
  });
});
