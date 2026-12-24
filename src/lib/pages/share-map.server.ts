import { publicMapPath } from '../atproto/paths';
import { FEED_SCOPES, beginConsent, canPostToFeed } from '../atproto/consent';
import { getAuth } from '../atproto/auth';
import { oauthSession } from '../atproto/session';
import { shareToFeed } from '../atproto/feed-post';
import { getPalateProfile } from '../atproto/palate-repo';
import { quadrantFor } from '../map/coordinates';
import { closestDrinks } from '../drinks/search';
import { loadRegister } from '../drinks/register.server';
import { titleOf } from '../drinks/register';
import { logError } from '../log';

/**
 * Share your map to Bluesky, posted from your own link: the post, or the
 * permission to make one, then back to where you were (Post/Redirect/Get).
 * Whose map is shared is the session's to say, never the address's. `null` is
 * nobody signed in.
 */
export async function handleSharePost(request: Request, url: URL): Promise<string | Response | null> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const session = await oauthSession(request);
  if (!session) return null;
  const back = (outcome: string) => `${publicMapPath(session.did)}?${outcome}=1#share`;
  try {
    if (!(await canPostToFeed(session))) {
      const auth = await getAuth();
      const response = auth && (await beginConsent(auth, request, session, FEED_SCOPES, back('sharingready')));
      return response || back('sharefailed');
    }
    const at = (await getPalateProfile(session))?.mapCoordinates;
    if (!at) return back('sharefailed');
    const nearest = closestDrinks(at, 1)[0];
    const register = await loadRegister();
    const mapUrl = new URL(publicMapPath(session.did), url.origin).toString();
    await shareToFeed(session, nearest ? titleOf(register, nearest.name) : '', quadrantFor(at.x, at.y).name, mapUrl);
    return back('shared');
  } catch (e) {
    logError('Could not share to the feed', e);
    return back('sharefailed');
  }
}
