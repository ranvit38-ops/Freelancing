import { describe, expect, it } from 'vitest';
import { homeMarkdown, notFoundMarkdown, prefersMarkdown } from './agent-markdown';

describe('prefersMarkdown', () => {
  it.each([
    ['text/markdown', true],
    ['text/markdown, text/html, */*', true],
    ['text/markdown;q=1.0, text/html;q=0.8', true],
    ['TEXT/MARKDOWN', true],
    ['text/html, text/markdown;q=0.5', false],
    ['text/markdown;q=0', false],
    ['text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,*/*;q=0.8', false],
    ['*/*', false],
    ['', false],
    [null, false],
  ])('%s -> %s', (accept, wanted) => expect(prefersMarkdown(accept)).toBe(wanted));
});

describe('the Markdown pages', () => {
  it('follow the llms.txt layout, with absolute links', () => {
    const md = homeMarkdown('https://lab.test', false);
    expect(md).toMatch(/^# Labhinge\n\n> .+\n/);
    expect(md).toContain('(https://lab.test/openapi.json)');
    expect(md.match(/\]\((?!https:\/\/lab\.test)/)).toBeNull();
    expect(md).toContain('coming soon');
    expect(md).toContain('## When to use Labhinge');
    expect(homeMarkdown('https://lab.test', true)).not.toContain('coming soon');
  });
  it('explain a 404 and say where to go', () => {
    expect(notFoundMarkdown('https://lab.test')).toContain('(https://lab.test/llms.txt)');
  });
});
