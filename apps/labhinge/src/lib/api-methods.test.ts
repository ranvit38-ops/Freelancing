import { redirect } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import { apiMethods } from './api-methods';

const request = new Request('https://lab.test/api/calendar/secret-token');

describe('apiMethods', () => {
  it('answers a method the address does not take with 405, in JSON, naming the ones it does', async () => {
    const r = await apiMethods({ GET: () => new Response('ok') }).POST(request, undefined);
    expect(r.status).toBe(405);
    expect(r.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
    expect(await r.json()).toMatchObject({ code: 'method_not_allowed' });
  });

  it('turns a crash into a JSON 500 that gives nothing away, and logs it without the address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await apiMethods({ GET: () => Promise.reject(new Error('password=hunter2')) }).GET(request, undefined);
    expect(r.status).toBe(500);
    const body = await r.text();
    expect(JSON.parse(body)).toMatchObject({ code: 'server_error' });
    expect(body).not.toContain('hunter2');
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-token');
    log.mockRestore();
  });

  it('never lets a lab’s records be labelled public, unless a route says otherwise', async () => {
    const plain = await apiMethods({ GET: () => Response.json({}) }).GET(request, undefined);
    expect(plain.headers.get('Cache-Control')).toBe('private, no-store');
    const own = await apiMethods({ GET: () => new Response('', { headers: { 'Cache-Control': 'max-age=60' } }) }).GET(request, undefined);
    expect(own.headers.get('Cache-Control')).toBe('max-age=60');
  });

  it('lets a redirect through', async () => {
    await expect(apiMethods({ GET: () => redirect('/login') }).GET(request, undefined)).rejects.toThrow('NEXT_REDIRECT');
  });
});
