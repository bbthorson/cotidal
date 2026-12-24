import type { APIRoute } from 'astro';
import { isValidTid } from '@atproto/syntax';
import { publishElicitation } from '@/lib/atproto/elicitation-repo';
import { ElicitationWriteSchema } from '@/lib/atproto/records';
import { apiErrors } from '@/lib/copy';
import { accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const route = 'POST /api/me/elicitation';

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, route);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(route, auth.kind);
  const { session } = auth;
  const expectedAccount = request.headers.get('X-Cotidal-Account');
  if (expectedAccount !== null && expectedAccount !== session.did) return fail(route, 'account-mismatch', 401, apiErrors.notConnected);

  const id = request.headers.get('X-Cotidal-Quiz');
  if (id !== null && (!expectedAccount || !isValidTid(id))) return fail(route, 'invalid', 400, apiErrors.invalidAnswers);
  const parsed = ElicitationWriteSchema.safeParse(body.data);
  if (!parsed.success) return fail(route, 'invalid', 400, apiErrors.invalidAnswers);

  try {
    const result = await publishElicitation(session, parsed.data, id ?? undefined);
    return respond(route, 'ok', 200, { success: true, uri: result.uri });
  } catch {
    return fail(route, 'write-failed', 500, apiErrors.publishAnswersFailed);
  }
};
