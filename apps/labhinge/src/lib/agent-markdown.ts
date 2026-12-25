import { PLANS } from './plans';

/** What the site says to programs that ask for Markdown instead of a page. */

/**
 * Whether an Accept header prefers Markdown to HTML. Browsers never list
 * text/markdown, so naming it at the same weight as HTML counts as asking.
 */
export function prefersMarkdown(accept: string | null): boolean {
  const weights = new Map<string, number>();
  for (const part of (accept ?? '').toLowerCase().split(',')) {
    const [type, ...params] = part.split(';').map((p) => p.trim());
    const q = Number(params.find((p) => p.startsWith('q='))?.slice(2) ?? 1);
    if (type) weights.set(type, Number.isNaN(q) ? 0 : q);
  }
  const markdown = weights.get('text/markdown') ?? 0;
  const html = weights.get('text/html') ?? weights.get('text/*') ?? weights.get('*/*') ?? 0;
  return markdown > 0 && markdown >= html;
}

/** The three steps on the front page, shared with it so the two cannot disagree. */
export const STEPS = [
  {
    title: 'Record the run while it is fresh',
    body: 'Purpose, protocol version, conditions, where the raw data lives, and what happened at the bench. One screen, and only the name is required.',
    withAi: 'Describe it in your own words and the form fills itself in for you to check.',
    image: 'landing-record',
    alt: 'The form for recording an experiment in a demo lab',
  },
  {
    title: 'See exactly what changed',
    body: 'Put runs side by side. Every condition, protocol version and result that differs is marked, and anything nobody wrote down says so.',
    image: 'landing-compare',
    alt: 'Three runs compared side by side, with the fields that differ highlighted',
  },
  {
    title: 'Catch the gaps before they matter',
    body: 'Record check lists every run with something missing, by student. Fix it this week, not when a reviewer asks next year.',
    image: 'landing-check',
    alt: 'Record check listing what each run is still missing, grouped by researcher',
  },
];

/** The front page in Markdown, which is also /llms.txt (llmstxt.org: a title, a summary, then lists of links). */
export function homeMarkdown(base: string, ai: boolean): string {
  return `# Labhinge

> Know what your lab recorded, and what it left out. Students record each run in one place, and whoever runs the lab sees whose records are thin and who has gone quiet.

Labhinge is a website for university research labs. A project is a study, an experiment is one run inside it, and a protocol is a versioned method the run followed.

${STEPS.map((s) => `- ${s.title}: ${s.body}`).join('\n')}

${ai ? 'The AI summarises what is documented and asks questions. It does not interpret results.' : 'The AI features are coming soon and are not switched on.'} Records are private to each lab and are never used to train models.

Using a lab's records needs an account made by a person in a browser. There are no API keys, no SDK and no MCP server.

## When to use Labhinge

- [A lab's experiment records are scattered or incomplete](${base}/guide): it suits a university group of up to ${PLANS.department.seats} people who want each run written down the same way, with what is missing pointed out
- [Someone needs to know what changed between two runs](${base}/guide): it compares conditions, protocol versions and results side by side
- [A person wants a copy of their own lab's records](${base}/developers): ask them to log in and use the export, or send their session cookie with their permission
- [When not to use it](${base}/about): instrument control, regulated work such as GLP or 21 CFR Part 11, or judging whether results are right

## Docs

- [Tutorial](${base}/guide): how to record, compare and check runs, step by step
- [Labhinge API](${base}/developers): the endpoints, how to sign in, and the error format
- [OpenAPI specification](${base}/openapi.json): the same endpoints, machine readable

## Product

- [Pricing](${base}/pricing): priced per lab, not per person
- [About](${base}/about): what it is, who it is for and who runs it
- [Contact](${base}/contact): help, feedback and security reports
- [What's new](${base}/changelog): what changed, newest first
- [Start a lab](${base}/signup): create an account
- [Log in](${base}/login)

## Optional

- [Privacy](${base}/privacy)
- [Terms](${base}/terms)
- [Sitemap](${base}/sitemap.xml)
`;
}

export function notFoundMarkdown(base: string): string {
  return `# 404: page not found

There is no page at this address. It may have been mistyped, moved or deleted.

- [What is on this site](${base}/llms.txt)
- [Labhinge API](${base}/developers)
- [Sitemap](${base}/sitemap.xml)
`;
}

export function markdownResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', Vary: 'Accept', 'Cache-Control': 'no-store' },
  });
}
