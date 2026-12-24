import type { APIRoute } from 'astro';
import { publishRecollections } from '@/lib/atproto/recollection-repo';
import { apiErrors } from '@/lib/copy';
import { buildRecollections } from '@/lib/pours/recollections.server';
import { accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const route = 'POST /api/me/recollections';

/** Drinks rated from memory, one or many, written together. They move no coordinate, so the palate is left alone. */
export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, route);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(route, auth.kind);

  const built = buildRecollections(body.data);
  if (!built.ok) return fail(route, 'invalid', 400, built.error);

  try {
    await publishRecollections(auth.session, built.records);
    return respond(route, 'ok', 200, { success: true, recollections: built.records });
  } catch {
    return fail(route, 'write-failed', 500, apiErrors.rememberFailed);
  }
};
