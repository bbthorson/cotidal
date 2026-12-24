import type { APIRoute } from 'astro';
import { z } from 'zod';
import { publishPalateProfile } from '@/lib/atproto/palate-repo';
import { apiErrors } from '@/lib/copy';
import type { UserProfile } from '@/lib/palate/profile';
import { accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const route = 'POST /api/me/palate';

const ProfileSchema = z.object({
  x: z.number().min(-10).max(10),
  y: z.number().min(-10).max(10),
  dislikesSmoke: z.boolean(),
  dislikesBitter: z.boolean(),
  dislikesAnise: z.boolean(),
  vibeTags: z.record(z.string(), z.number()),
  variance: z.object({ x: z.number().min(0), y: z.number().min(0) }).optional(),
});

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, route);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(route, auth.kind);
  const { session } = auth;
  const expectedAccount = request.headers.get('X-Cotidal-Account');
  if (expectedAccount !== null && expectedAccount !== session.did) return fail(route, 'account-mismatch', 401, apiErrors.notConnected);

  const parsed = ProfileSchema.safeParse(body.data);
  if (!parsed.success) return fail(route, 'invalid', 400, apiErrors.invalidProfile);

  try {
    const result = await publishPalateProfile(session, parsed.data as UserProfile);
    return respond(route, 'ok', 200, { success: true, uri: result.uri });
  } catch {
    return fail(route, 'write-failed', 500, apiErrors.publishFailed);
  }
};
