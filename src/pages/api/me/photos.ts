import type { APIRoute } from 'astro';
import { MenuPhotoPostSchema, menuPhotoStore, parsePostLink, postHref, postMenuPhoto } from '@/lib/atproto/menu-photo.server';
import { apiErrors } from '@/lib/copy';
import { logError } from '@/lib/log';
import { accountSession, accountWriteFailed, fail, readJson, respond } from './_shared';

const route = 'POST /api/me/photos';

/** A photo of a bar's menu, posted to the member's own Bluesky. */
export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, route);
  if (!body.ok) return body.response;

  const auth = await accountSession(request);
  if (auth.kind !== 'ready') return accountWriteFailed(route, auth.kind);

  const post = MenuPhotoPostSchema.safeParse(body.data);
  if (!post.success) return fail(route, 'invalid', 400, apiErrors.photoInvalid);

  try {
    const posted = await postMenuPhoto(menuPhotoStore(auth.session), post.data);
    if (posted === 'permission-needed') return fail(route, 'denied', 403, apiErrors.photoNotAllowed);
    const at = parsePostLink(posted.uri);
    return respond(route, 'ok', 200, { success: true, url: at ? postHref(at.actor, at.rkey) : posted.uri });
  } catch (e) {
    logError('Could not post a menu photo', e);
    return fail(route, 'write-failed', 500, apiErrors.photoPostFailed);
  }
};
