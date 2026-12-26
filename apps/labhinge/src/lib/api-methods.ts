import { unstable_rethrow } from 'next/navigation';
import { apiError } from './api-error';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Method = (typeof METHODS)[number];
type Handler<Context> = (request: Request, context: Context) => Response | Promise<Response>;

/**
 * A route's handlers, plus the two answers Next gives without a body: a method
 * the address does not take, and a crash. Both come back as JSON like every
 * other error. Use: export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: get });
 */
export function apiMethods<Context>(handlers: Partial<Record<Method, Handler<Context>>>): Record<Method | 'OPTIONS', Handler<Context>> {
  const allow = [...METHODS.filter((m) => handlers[m]), ...(handlers.GET ? ['HEAD'] : []), 'OPTIONS'].join(', ');
  const all = Object.fromEntries(
    METHODS.map((method) => {
      const handler = handlers[method];
      if (!handler) return [method, () => apiError(405, `This address does not take ${method}.`, { headers: { Allow: allow } })];
      return [
        method,
        async (request: Request, context: Context) => {
          try {
            const response = await handler(request, context);
            // A lab's records: the host would otherwise label them "public".
            if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-store');
            return response;
          } catch (error) {
            // Next's own redirects and not-founds are thrown too, and are not failures.
            unstable_rethrow(error);
            // Never the address: a calendar link's is a password.
            console.error(`[labhinge] ${method} failed`, error);
            return apiError(500, 'Something went wrong on the server.');
          }
        },
      ];
    }),
  ) as Record<Method, Handler<Context>>;
  return { ...all, OPTIONS: () => new Response(null, { status: 204, headers: { Allow: allow } }) };
}
