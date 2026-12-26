/**
 * Every error the API returns, in one shape a program can act on:
 *
 *   { "error": "what went wrong", "code": "not_authenticated", "hint": "what to do next" }
 *
 * `error` stays a plain sentence because the pages show it to people as it is.
 */
export const API_ERRORS = {
  400: { code: 'bad_request', hint: 'Check the request against /openapi.json, correct it and send it again.' },
  401: { code: 'not_authenticated', hint: 'Log in at /login and send the session cookie. There are no API keys.' },
  402: { code: 'plan_required', hint: 'The lab’s plan does not allow this. An owner can change the plan at /billing.' },
  403: { code: 'forbidden', hint: 'This account’s role does not allow it. Ask an owner or admin of the lab.' },
  404: { code: 'not_found', hint: 'Check the address and the id. A record in another lab also reads as not found. Endpoints are listed in /openapi.json.' },
  405: { code: 'method_not_allowed', hint: 'Use one of the methods in the Allow header.' },
  409: { code: 'conflict', hint: 'Someone else changed this first. Load the latest version and make the change again.' },
  410: { code: 'gone', hint: 'The content is no longer stored. Upload it again.' },
  413: { code: 'too_large', hint: 'Send a smaller file.' },
  415: { code: 'unsupported_type', hint: 'Send one of the file types named in the error.' },
  422: { code: 'unprocessable', hint: 'The request was understood but held nothing usable. Change its content.' },
  429: { code: 'rate_limited', hint: 'Wait for the time given in the error, then try again.' },
  500: { code: 'server_error', hint: 'Try again shortly.' },
  502: { code: 'upstream_failed', hint: 'A service this depends on failed. Try again shortly.' },
  503: { code: 'not_configured', hint: 'This feature is not switched on for this site.' },
  507: { code: 'storage_full', hint: 'Delete files the lab no longer needs, or ask an owner to change the plan.' },
} as const;

export function apiError(status: number, error: string, init: { hint?: string; headers?: HeadersInit; retryAfterSec?: number } = {}): Response {
  const known = API_ERRORS[status as keyof typeof API_ERRORS] ?? API_ERRORS[status < 500 ? 400 : 500];
  const headers = new Headers(init.headers);
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
  if (init.retryAfterSec) headers.set('Retry-After', String(Math.ceil(init.retryAfterSec)));
  return Response.json({ error, code: known.code, hint: init.hint ?? known.hint }, { status, headers });
}
