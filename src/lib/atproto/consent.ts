import { ScopePermissions } from '@atproto/oauth-scopes';
import { grantsScope, type AtprotoAuth, type OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { workersEnv } from '../runtime';
import { STAFF_BAR_SCOPE, VENUE_BAR_SCOPE } from './spaces';

export const CORE_TASTE_SCOPE = 'atproto include:app.cotidal.authTaste';
export const POST_SCOPE = 'repo:app.bsky.feed.post?action=create';
/** A post's photo is uploaded on its own permission. */
export const PHOTO_SCOPE = 'blob:image/*';
/** Asked for together, so whoever may post may post a photo. */
export const FEED_SCOPES = [POST_SCOPE, PHOTO_SCOPE];
/** A bar's venue, its menus, and the photo on its site. */
export const VENUE_PUBLISH_SCOPES = [
  'repo:app.cotidal.venue?action=create&action=update',
  'repo:app.cotidal.menu?action=create',
  PHOTO_SCOPE,
];

/** Leave off until the permission set resolves from multiple authorization servers. */
export async function scopedConsentEnabled(): Promise<boolean> {
  const env = await workersEnv();
  return (env?.ATPROTO_SCOPED_CONSENT ?? process.env.ATPROTO_SCOPED_CONSENT) === 'true';
}

export function canWriteRepo(granted: string, collection: string, action: 'create' | 'update'): boolean {
  return granted.split(/\s+/).includes('transition:generic') || new ScopePermissions(granted).allowsRepo({ collection, action });
}

export function canUploadPhoto(granted: string): boolean {
  return granted.split(/\s+/).includes('transition:generic') || new ScopePermissions(granted).allowsBlob({ mime: 'image/jpeg' });
}

/** Whether a session holding `granted` may write everything `/bars` writes in public: `VENUE_PUBLISH_SCOPES`. */
export function grantsVenuePublishing(granted: string): boolean {
  return (
    canWriteRepo(granted, 'app.cotidal.venue', 'create') &&
    canWriteRepo(granted, 'app.cotidal.venue', 'update') &&
    canWriteRepo(granted, 'app.cotidal.menu', 'create') &&
    canUploadPhoto(granted)
  );
}

export async function readGrantedScope(session: Pick<OAuthSession, 'getTokenInfo'>): Promise<string> {
  try {
    return (await session.getTokenInfo()).scope;
  } catch {
    return '';
  }
}

/** Whether this member lets Cotidal post for them; with `photo`, whether the post may carry one. */
export async function canPostToFeed(session: Pick<OAuthSession, 'getTokenInfo'>, { photo = false } = {}): Promise<boolean> {
  if (!(await scopedConsentEnabled())) return true;
  const granted = await readGrantedScope(session);
  if (!canWriteRepo(granted, 'app.bsky.feed.post', 'create')) return false;
  return !photo || canUploadPhoto(granted);
}

/**
 * Carry only previously granted, app-declared extras into this authorization
 * request. Read by what a grant allows, not its text: a server may write a
 * scope back differently (a bar's own space comes back naming its DID).
 */
export function stepUpScope(granted: string, requested: readonly string[], did: string): string {
  const allowed = [...new Set([...FEED_SCOPES, ...VENUE_PUBLISH_SCOPES, VENUE_BAR_SCOPE, STAFF_BAR_SCOPE])];
  return allowed.filter((scope) => requested.includes(scope) || grantsScope(granted, scope, did)).join(' ');
}

export async function beginConsent(
  auth: Pick<AtprotoAuth, 'authorize'>,
  request: Request,
  session: Pick<OAuthSession, 'getTokenInfo' | 'did'>,
  requested: readonly string[],
  returnTo: string,
): Promise<Response | null> {
  const extraScope = stepUpScope(await readGrantedScope(session), requested, session.did);
  const started = await auth.authorize(request, { handle: session.did, extraScope, returnTo });
  if (!started.ok) return null;
  const headers = new Headers({ Location: started.url });
  for (const cookie of started.cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}
