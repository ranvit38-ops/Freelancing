import Link from 'next/link';
import { API_ERRORS } from '@/lib/api-error';
import { openApiSpec } from '@/lib/openapi';
import { siteUrl } from '@/lib/site-url';

// The public address is set on the host, not at build.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'API documentation',
  description: 'The read-only Labhinge API: how to sign in, the endpoints for downloading a lab’s own records, and the error format.',
  alternates: { canonical: '/developers' },
};

const link = 'text-accent underline underline-offset-2';
const block = 'mt-3 whitespace-pre-wrap break-words rounded-lg bg-raised p-3 font-mono text-xs leading-5';

/** Public: what a program can read from Labhinge. The endpoints come from the published spec, so the two cannot differ. */
export default function DevelopersPage() {
  const spec = openApiSpec(siteUrl());
  const cookie = spec.components.securitySchemes.sessionCookie.name;
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-2xl px-6 py-12 outline-none">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Labhinge
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Labhinge API</h1>
      <p className="mt-2 text-sm text-muted">Read-only addresses for downloading your lab&rsquo;s own records.</p>

      <section aria-labelledby="about" className="mt-10">
        <h2 id="about" className="text-sm font-semibold text-accent">
          What it is
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">
          These are the addresses behind the download buttons and the calendar link on the site. They read records and
          never change them. There are no API keys, and there is no OAuth, SDK, command line tool, MCP server or webhooks.
        </p>
        <p className="mt-3 text-sm leading-6 text-muted">
          There is one version, with no version number in the address. Changes are listed in{' '}
          <Link href="/changelog" className={link}>
            What&rsquo;s new
          </Link>
          .
        </p>
        <p className="mt-3 text-sm leading-6 text-muted">
          The same list for programs is at{' '}
          <a href="/openapi.json" className={link}>
            /openapi.json
          </a>{' '}
          (OpenAPI 3.1). A short summary of the site is at{' '}
          <a href="/llms.txt" className={link}>
            /llms.txt
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="sign-in" className="mt-10">
        <h2 id="sign-in" className="text-sm font-semibold text-accent">
          How to sign in
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">
          <Link href="/login" className={link}>
            Log in
          </Link>{' '}
          with a browser. The site sets a cookie named <code className="break-all font-mono text-xs">{cookie}</code>, and
          each request must send it. It lasts 30 days, or until you log out. It gives full access to your account, so
          keep it secret. If you are in several labs, you read the one you last selected on the site.
        </p>
        <pre className={block}>{`curl -b "${cookie}=YOUR_COOKIE" -o activity.csv ${spec.servers[0]!.url}/api/activity`}</pre>
      </section>

      <section aria-labelledby="endpoints" className="mt-10">
        <h2 id="endpoints" className="text-sm font-semibold text-accent">
          Endpoints
        </h2>
        <ol className="mt-3 space-y-8">
          {Object.entries(spec.paths).flatMap(([path, methods]) =>
            Object.entries(methods).map(([method, op]) => (
              <li key={op.operationId}>
                <article>
                  <h3 className="font-medium">{op.summary}</h3>
                  <p className="mt-0.5 break-all font-mono text-xs">
                    {method.toUpperCase()} {path}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-muted">{op.description}</p>
                  {op.parameters && (
                    <>
                      <h4 className="mt-3 text-xs font-medium">Parameters</h4>
                      <dl className="mt-1 space-y-1 text-sm leading-6 text-muted">
                        {op.parameters.map((p) => (
                          <div key={p.name}>
                            <dt className="inline font-mono text-xs text-fg">{p.name}</dt>{' '}
                            <dd className="inline">
                              {p.required ? 'Required.' : 'Optional.'} {p.description}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </>
                  )}
                  <h4 className="mt-3 text-xs font-medium">Responses</h4>
                  <dl className="mt-1 space-y-1 text-sm leading-6 text-muted">
                    {Object.entries(op.responses).map(([status, response]) => (
                      <div key={status}>
                        <dt className="inline font-mono text-xs text-fg">{status}</dt>{' '}
                        <dd className="inline">{response.description}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              </li>
            )),
          )}
        </ol>
      </section>

      <section aria-labelledby="errors" className="mt-10">
        <h2 id="errors" className="text-sm font-semibold text-accent">
          Errors
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">
          Errors are JSON with three parts: what went wrong, a code for programs, and what to do next. The one exception
          above is a file that is no longer stored, which answers in plain text. This is what a request without the
          cookie gets, with status 401:
        </p>
        <pre className={block}>{JSON.stringify({ error: 'Not authenticated', ...API_ERRORS[401] }, null, 2)}</pre>
        <p className="mt-3 text-sm leading-6 text-muted">
          A method an address does not take gets status 405, and an unexpected failure on the server gets status 500, both in the same form.
        </p>
      </section>
    </main>
  );
}
