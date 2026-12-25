import { describe, expect, it } from 'vitest';
import { API_ERRORS, apiError } from './api-error';

describe('apiError', () => {
  it('answers with a message, a code and a hint', async () => {
    const r = apiError(401, 'Not authenticated', { headers: { 'Cache-Control': 'no-store' } });
    expect(r.status).toBe(401);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toEqual({ error: 'Not authenticated', code: 'not_authenticated', hint: API_ERRORS[401].hint });
  });
  it('tells a program how long to wait', () => {
    expect(apiError(429, 'Slow down', { retryAfterSec: 12.3 }).headers.get('retry-after')).toBe('13');
  });
  it('still gives a code for a status it has no entry for', async () => {
    expect(await apiError(418, 'x').json()).toMatchObject({ code: 'bad_request' });
    expect(await apiError(504, 'x').json()).toMatchObject({ code: 'server_error' });
  });
});
