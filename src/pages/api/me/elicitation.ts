import type { APIRoute } from 'astro';
import { isValidTid } from '@atproto/syntax';
import { publishElicitation } from '@/lib/atproto/publish';
import { ElicitationWriteSchema } from '@/lib/atproto/records';
import { oauthSession } from '@/lib/atproto/session';
import { apiErrors } from '@/lib/copy';
import { fail, json, readJson } from './_shared';

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const session = await oauthSession(request);
  if (!session) return fail(apiErrors.notConnected, 401);
  const expectedAccount = request.headers.get('X-Cotidal-Account');
  if (expectedAccount !== null && expectedAccount !== session.did) return fail(apiErrors.notConnected, 401);

  const id = request.headers.get('X-Cotidal-Quiz');
  if (id !== null && (!expectedAccount || !isValidTid(id))) return fail(apiErrors.invalidAnswers, 400);
  const parsed = ElicitationWriteSchema.safeParse(body.data);
  if (!parsed.success) return fail(apiErrors.invalidAnswers, 400);

  try {
    const result = await publishElicitation(session, parsed.data, id ?? undefined);
    return json({ success: true, uri: result.uri });
  } catch (e) {
    console.error('Failed to publish answers:', e);
    return fail(apiErrors.publishAnswersFailed, 500);
  }
};
