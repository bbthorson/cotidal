import type { APIRoute } from 'astro';
import type { LogDrinkOptions } from '@/lib/api-client';
import { getPours } from '@/lib/atproto/pour-repo';
import { apiErrors } from '@/lib/copy';
import { logPour, sessionStore } from '@/lib/pours/pours.server';
import { invalidatePublicPours, publicFeedDrinkFor } from '@/lib/pours/public-feed.server';
import { accountLimit, accountReadFailed, accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const read = 'GET /api/me/pours';
const write = 'POST /api/me/pours';

export const GET: APIRoute = async ({ request, url }) => {
  const auth = await accountSession(request);
  if (auth.kind === 'signed-out') return respond(read, 'signed-out', 401, { status: 'signed-out', error: apiErrors.notConnected }, ['session']);
  if (auth.kind !== 'ready') return accountReadFailed(read, ['session']);
  try {
    const pours = await getPours(auth.session, accountLimit(url), true);
    const status = pours.length ? 'ok' : 'empty';
    return respond(read, status, 200, { status, pours });
  } catch {
    return accountReadFailed(read, ['pours']);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson<Partial<LogDrinkOptions>>(request, write);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(write, auth.kind);
  const appUrl = new URL(request.url).origin;
  const configuredDrink = body.data?.publicFeed === true ? await publicFeedDrinkFor(auth.session.did) : undefined;
  const publicFeedDrink = configuredDrink && await (await import('@/lib/drinks/drink-entry.server')).loadDrinkEntry(configuredDrink) ? configuredDrink : undefined;
  const result = await logPour(sessionStore(auth.session), body.data, { appUrl, publicFeedDrink });
  if (!result.ok) {
    const outcome = result.status === 400 ? 'invalid' : result.status === 403 ? 'denied' : result.status === 409 ? 'conflict' : 'write-failed';
    return fail(write, outcome, result.status, result.error);
  }
  if (publicFeedDrink) invalidatePublicPours();
  return respond(write, 'ok', 200, {
    success: true,
    profile: result.profile,
    uri: result.uri,
    ...(result.crosspost ? { crosspost: result.crosspost } : {}),
    ...(publicFeedDrink ? { publicFeedDrink } : {}),
  });
};
