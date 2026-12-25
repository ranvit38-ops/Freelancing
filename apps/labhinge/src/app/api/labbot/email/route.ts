import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { rateLimit } from '@/server/limits';
import { getSession } from '@/server/auth';
import { emailToLab } from '@/server/doc-mail';

export const runtime = 'nodejs';

/** Emails a LabBot answer to people in the lab, or to yourself. */
async function post(request: Request) {
  const session = await getSession();
  if (!session) return apiError(401, 'Sign in again.');
  const limit = await rateLimit(`doc-email:${session.userId}`, { limit: 10, windowMs: 10 * 60_000 });
  if (!limit.ok) return apiError(429, `Try again in ${limit.retryAfterSec} seconds.`, { retryAfterSec: limit.retryAfterSec });

  const body = (await request.json().catch(() => ({}))) as { to?: unknown; question?: unknown; answer?: unknown };
  const to = Array.isArray(body.to) ? body.to.filter((x): x is string => typeof x === 'string') : [];
  const question = typeof body.question === 'string' ? body.question.slice(0, 2000) : '';
  const answer = typeof body.answer === 'string' ? body.answer.slice(0, 20_000) : '';
  if (!answer) return apiError(400, 'There is no answer to send yet.');

  const result = await emailToLab(session, {
    recipientIds: to,
    subject: `LabBot: ${question.slice(0, 80) || 'an answer'} (from ${session.userName})`,
    text: [`${session.userName} asked LabBot in ${session.workspaceName}:`, question, '', answer].join('\n'),
  });
  return 'error' in result ? apiError(400, result.error, { hint: 'Choose people in this lab. If sending itself failed, check Settings → Email.' }) : NextResponse.json(result);
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ POST: post });
