import { publicMapPath } from '../atproto/paths';
import { getLatestElicitation } from '../atproto/elicitation-repo';
import { listOwn } from '../atproto/list-records';
import { getPalateProfile } from '../atproto/palate-repo';
import { getKeptPours } from '../atproto/pour-repo';
import { removeRecords } from '../atproto/remove-records';
import { readRecollection, RECOLLECTION_COLLECTION } from '../atproto/records';
import { oauthSession } from '../atproto/session';
import { pour as pourCopy } from '../copy';
import { logError } from '../log';
import { ratedDrinkName } from '../palate/ratings';
import { palateWithout } from '../pours/remove-pours.server';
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
 * Take one pour off your log, or one drink you rated from memory, posted from your own link, then back to it
 * (Post/Redirect/Get). Whose it is is the session's to say: only what
 * is found in their own list is removed. The fields are the log's rows'
 * (`PourLedger`, `Recollections`). `null` is nobody signed in.
 */
export async function handleRemovePost(request: Request, url: URL, form: FormData): Promise<string | Response | null> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const session = await oauthSession(request);
  if (!session) return null;
  const back = (outcome: keyof typeof OUTCOMES) => `${publicMapPath(session.did)}?${outcome}=1#yours`;
  try {
    const memory = form.get('memory');
    if (memory !== null) {
      // Every memory of it: with only the latest gone, an older one would speak for the drink again.
      const of = (value: unknown) => {
        const r = readRecollection(value);
        return r && ratedDrinkName(r);
      };
      const found = (await listOwn(session, RECOLLECTION_COLLECTION)).filter(({ value }) => of(value) === memory);
      if (found.length === 0) return back('removegone');
      await removeRecords(session, found, null);
      return back('removed');
    }
    const [kept, prior, quiz] = await Promise.all([getKeptPours(session), getPalateProfile(session, true), getLatestElicitation(session, true)]);
    const rkey = form.get('pour');
    const venueDid = form.get('bar') || undefined;
    const found = [...kept].find(([, key]) => key.rkey === rkey && key.venueDid === venueDid);
    if (!found) return back('removegone');
    const [pour, key] = found;

    const moved = await removeRecords(session, [key], palateWithout(prior, quiz, [...kept.keys()], [pour]));
    if (pour.publicFeed) invalidatePublicPours();
    return back(moved ? 'removed' : 'removedonly');
  } catch (e) {
    logError('Could not remove a pour', e);
    return back('removefailed');
  }
}
