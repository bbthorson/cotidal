import { publicMapPath } from '../atproto/paths';
import { getKeptPours, getLatestElicitation, getPalateProfile, removePour } from '../atproto/publish';
import type { Palate } from '../atproto/records';
import { oauthSession } from '../atproto/session';
import { pour as pourCopy } from '../copy';
import { logError } from '../log';
import { toDynamicRecord } from '../palate/palate-state';
import { withoutPour } from '../palate/without-pour';
import { invalidatePublicPours } from '../pours/public-feed.server';

const OUTCOMES = {
  removed: { text: pourCopy.remove.done, error: false },
  removedonly: { text: pourCopy.remove.stayed, error: false },
  removegone: { text: pourCopy.remove.gone, error: false },
  removefailed: { text: pourCopy.remove.failed, error: true },
} as const;

/** What to say on the way back from `handleRemovePost`, or null. */
export function removalNotice(params: URLSearchParams): { text: string; error: boolean } | null {
  const outcome = (Object.keys(OUTCOMES) as (keyof typeof OUTCOMES)[]).find((key) => params.has(key));
  return outcome ? OUTCOMES[outcome] : null;
}

/**
 * Take one pour off your log, posted from your own link, then back to it
 * (Post/Redirect/Get). Whose pour it is is the session's to say: only a pour
 * found in their own list is removed. The fields are `RemovePour`'s. `null` is nobody signed in.
 */
export async function handleRemovePost(request: Request, url: URL, form: FormData): Promise<string | Response | null> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const session = await oauthSession(request);
  if (!session) return null;
  const back = (outcome: keyof typeof OUTCOMES) => `${publicMapPath(session.did)}?${outcome}=1#yours`;
  try {
    const [kept, prior, quiz] = await Promise.all([getKeptPours(session), getPalateProfile(session, true), getLatestElicitation(session, true)]);
    const rkey = form.get('pour');
    const venueDid = form.get('bar') || undefined;
    const found = [...kept].find(([, key]) => key.rkey === rkey && key.venueDid === venueDid);
    if (!found) return back('removegone');
    const [pour, key] = found;

    const after =
      prior && withoutPour({ ...prior.mapCoordinates, aversions: prior.aversions, vibeTags: prior.vibeTags }, quiz, [...kept.keys()], pour, 'record');
    const palate: Palate | null = after
      ? {
          ...prior,
          mapCoordinates: after.at,
          dynamicState: toDynamicRecord(after.state),
          aversions: after.aversions,
          vibeTags: after.vibeTags,
          updatedAt: new Date().toISOString(),
        }
      : null;
    const moved = await removePour(session, key, palate);
    if (pour.publicFeed) invalidatePublicPours();
    return back(moved ? 'removed' : 'removedonly');
  } catch (e) {
    logError('Could not remove a pour', e);
    return back('removefailed');
  }
}
