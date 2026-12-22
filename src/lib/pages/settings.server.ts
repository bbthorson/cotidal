import { settings as copy, publicSafety } from '../copy';
import { readPublicPalate } from '../atproto/public-read';
import { memberCodeUrl, qrPath } from '../map/coaster';
import { sampleTerrain } from '../palate/terrain';
import { terrainOf } from '../palate/taste-reading';
import { getAuth } from '../atproto/auth';
import { AUTH_BASE_PATH, publicMapLinks, publicMapPath, signedOutPath } from '../atproto/paths';
import { POST_SCOPE, canWriteRepo, scopedConsentEnabled, beginConsent, readGrantedScope } from '../atproto/consent';
import { oauthSession } from '../atproto/session';
import { getPalateProfile, shareToFeed } from '../atproto/publish';
import { authorizeContext } from '../mcp/authorize-context.server';
import { disconnectAssistant, listAssistants, type ConnectedAssistant } from '../settings/assistants.server';
import { quadrantFor } from '../map/coordinates';
import { closestDrinks } from '../drinks/search';
import { loadRegister } from '../drinks/register.server';
import { titleOf } from '../drinks/register';
import { logError } from '../log';

export interface MemberAccount {
  did: string;
  handle: string | null;
}

/**
 * Handle POST form actions on `/settings` (`intent=share` or disconnecting an
 * assistant grant) and return the Post/Redirect/Get target path.
 */
export async function handleSettingsPost(request: Request, url: URL, account: MemberAccount): Promise<string | Response> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const intent = form?.get('intent');
  if (intent === 'revoke') {
    // A collapsed disclosure is not confirmation. Require the explicit form choice too.
    if (form?.get('confirmRevoke') !== 'yes') return '/settings?revokefailed=1#access';
    try {
      const session = await oauthSession(request);
      const auth = await getAuth();
      if (!session || session.did !== account.did || !auth) return '/settings?revokefailed=1#access';
      const context = await authorizeContext(url);
      const grants = context ? await listAssistants(context.oauth, account.did) : [];
      if (context) for (const grant of grants) await disconnectAssistant(context.oauth, account.did, grant.grantId);
      await session.signOut();
      const logout = await auth.handle(new Request(new URL(`${AUTH_BASE_PATH}/logout`, url), {
        method: 'POST',
        headers: { Cookie: request.headers.get('Cookie') ?? '' },
      }));
      if (!logout || (logout.status !== 204 && logout.status !== 303)) return '/settings?revokefailed=1#access';
      const headers = new Headers(logout.headers);
      headers.set('Location', signedOutPath);
      return new Response(null, { status: 303, headers });
    } catch (error) {
      logError('Could not revoke Cotidal access', error);
      return '/settings?revokefailed=1#access';
    }
  }
  if (intent === 'share') {
    let outcome = 'shared';
    try {
      const session = await oauthSession(request);
      if (session && await scopedConsentEnabled() && !canWriteRepo(await readGrantedScope(session), 'app.bsky.feed.post', 'create')) {
        const auth = await getAuth();
        if (!auth) return '/settings?sharefailed=1#map';
        const response = await beginConsent(auth, request, session, [POST_SCOPE], '/settings?sharingready=1#map');
        return response ?? '/settings?sharefailed=1#map';
      }
      const palate = session ? await getPalateProfile(session) : null;
      const at = palate?.mapCoordinates;
      if (!session || !at) {
        outcome = 'nomap';
      } else {
        const nearest = closestDrinks(at, 1)[0];
        const register = await loadRegister();
        const mapUrl = new URL(publicMapPath(session.did), url.origin).toString();
        await shareToFeed(session, nearest ? titleOf(register, nearest.name) : '', quadrantFor(at.x, at.y).name, mapUrl);
      }
    } catch (e) {
      logError('Could not share to the feed', e);
      outcome = 'sharefailed';
    }
    return `/settings?${outcome}=1#map`;
  }

  if (intent !== 'disconnect') return '/settings';
  let outcome = 'disconnected';
  try {
    const context = await authorizeContext(url);
    if (!context) throw new Error('Assistants are off here');
    await disconnectAssistant(context.oauth, account.did, String(form?.get('grant') ?? ''));
  } catch (e) {
    logError('Could not disconnect an assistant', e);
    outcome = 'failed';
  }
  return `/settings?${outcome}=1#assistants`;
}

/**
 * Load all server-side view data for `/settings`.
 */
export async function loadSettingsPage(url: URL, account: MemberAccount) {
  const context = await authorizeContext(url);
  let assistants: ConnectedAssistant[] | null = null;
  let listFailed = false;
  if (context) {
    try {
      assistants = await listAssistants(context.oauth, account.did);
    } catch (e) {
      logError('Could not list connected assistants', e);
      listFailed = true;
    }
  }

  const has = (key: string) => url.searchParams.has(key);
  const assistantNotice = has('disconnected') ? copy.disconnected : has('failed') ? copy.disconnectFailed : null;
  const mapNotice = has('shared')
    ? { text: copy.shared, error: false }
    : has('sharefailed')
      ? { text: copy.shareFailed, error: true }
      : has('sharingready')
        ? { text: copy.sharePermission, error: false }
        : has('nomap')
        ? { text: copy.shareNoMap, error: true }
        : null;

  const palate = await readPublicPalate(account.did, { taste: true });
  const ground =
    palate.status === 'ok'
      ? sampleTerrain(terrainOf(palate.taste?.start ?? null, palate.palate, palate.taste?.ratings ?? []), 0.5)
      : null;
  const codeHref = memberCodeUrl(url.origin, account.did);
  const qr = qrPath(codeHref);

  return {
    assistantsEnabled: !!context,
    assistants,
    listFailed,
    assistantNotice,
    mapNotice,
    ground,
    codeHref,
    qr,
    name: 'actor' in palate && palate.actor?.handle ? `@${palate.actor.handle}` : publicSafety.unidentified,
    revokeFailed: has('revokefailed'),
    mapHref: publicMapLinks(account.did, 'actor' in palate ? palate.actor : null).readable,
  };
}
