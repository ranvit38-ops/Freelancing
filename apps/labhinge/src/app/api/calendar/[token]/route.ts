import { NextResponse } from 'next/server';
import { apiError } from '@/lib/api-error';
import { apiMethods } from '@/lib/api-methods';
import { buildIcs } from '@/lib/ics';
import { todayIso } from '@/lib/tasks';
import { publicBaseUrl } from '@/server/mailer';
import { calendarFeed } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The address Google Calendar (or Apple, or Outlook) subscribes to.
 *
 * No login: calendar apps cannot log in. The long random token in the path is
 * the whole credential, and it opens one person's view of one lab's calendar
 * and nothing else. "Make a new link" on the Calendar page replaces it.
 */
async function get(request: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const token = params.token.replace(/\.ics$/, '');
  const feed = await calendarFeed(token, todayIso());
  if (!feed) return apiError(404, 'This calendar link has been replaced or switched off.', { hint: 'Copy a new link from the Calendar page in Labhinge and subscribe to that one.' });

  const host = new URL(publicBaseUrl() ?? request.url).host;
  const body = buildIcs({
    calendarName: `${feed.workspaceName} (Labhinge)`,
    host,
    events: feed.events,
    deadlines: feed.deadlines,
    now: new Date(),
  });
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="labhinge.ics"',
      'Cache-Control': 'no-store',
    },
  });
}

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = apiMethods({ GET: get });
