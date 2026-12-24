import type { APIRoute } from 'astro';
import { isValidTid } from '@atproto/syntax';
import { publishMoreAnswers } from '@/lib/atproto/elicitation-repo';
import { ElicitationWriteSchema } from '@/lib/atproto/records';
import { apiErrors } from '@/lib/copy';
import { accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const route = 'POST /api/me/answers';

/**
 * A second visit's answers: the record that holds every one of them, and the
 * palate moved by them, together. The first visit's are `/api/me/elicitation`
 * and `/api/me/palate`, which put a taste where the questions say and nowhere else.
 */
export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, route);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(route, auth.kind);
  if (request.headers.get('X-Cotidal-Account') !== auth.session.did) return fail(route, 'account-mismatch', 401, apiErrors.notConnected);

  const id = request.headers.get('X-Cotidal-Quiz');
  const parsed = ElicitationWriteSchema.safeParse(body.data);
  if (!id || !isValidTid(id) || !parsed.success) return fail(route, 'invalid', 400, apiErrors.invalidAnswers);

  try {
    await publishMoreAnswers(auth.session, parsed.data, id);
    return respond(route, 'ok', 200, { success: true });
  } catch {
    return fail(route, 'write-failed', 500, apiErrors.publishAnswersFailed);
  }
};
