import type { APIRoute } from 'astro';
import { getLatestElicitation } from '@/lib/atproto/elicitation-repo';
import { getPalateProfile } from '@/lib/atproto/palate-repo';
import { getPours } from '@/lib/atproto/pour-repo';
import { getRecollections } from '@/lib/atproto/recollection-repo';
import { apiErrors } from '@/lib/copy';
import { profileFromPalate } from '@/lib/palate/profile';
import { accountLimit, accountReadFailed, accountSession, respond } from './_shared';

const route = 'GET /api/me';

/** One restore for the map's initial palate, ledger, latest quiz and recollections. */
export const GET: APIRoute = async ({ request, url }) => {
  const auth = await accountSession(request);
  if (auth.kind === 'signed-out') return respond(route, 'signed-out', 401, { status: 'signed-out', error: apiErrors.notConnected }, ['session']);
  if (auth.kind !== 'ready') return accountReadFailed(route, ['session']);

  const reads = await Promise.allSettled([
    getPalateProfile(auth.session, true), getPours(auth.session, accountLimit(url), true), getLatestElicitation(auth.session, true), getRecollections(auth.session, true),
  ] as const);
  const [palate, pours, quiz, recollections] = reads;
  if (palate.status === 'rejected' || pours.status === 'rejected' || quiz.status === 'rejected' || recollections.status === 'rejected') {
    const stages = (['palate', 'pours', 'quiz', 'recollections'] as const).filter((_, i) => reads[i].status === 'rejected');
    return accountReadFailed(route, stages);
  }
  const profile = palate.value ? profileFromPalate(palate.value) : null;
  const status = !profile && !pours.value.length && !quiz.value && !recollections.value.length ? 'empty' : 'ok';
  return respond(route, status, 200, { status, profile, pours: pours.value, quiz: quiz.value, recollections: recollections.value });
};
