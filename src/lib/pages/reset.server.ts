import { getLatestElicitation } from '../atproto/elicitation-repo';
import { listOwn } from '../atproto/list-records';
import { getPalateProfile, publishRawPalateRecord } from '../atproto/palate-repo';
import { getKeptPours } from '../atproto/pour-repo';
import { getRecollections } from '../atproto/recollection-repo';
import { removeRecords } from '../atproto/remove-records';
import { ELICITATION_COLLECTION, PALATE_COLLECTION, POUR_COLLECTION, RECOLLECTION_COLLECTION } from '../atproto/records';
import { oauthSession } from '../atproto/session';
import { reset as copy } from '../copy';
import { logError } from '../log';
import { currentRecollections } from '../palate/ratings';
import { aversionsFrom, RESET_INTENTS, type ResetIntent } from '../palate/reset';
import { palateWithout } from '../pours/remove-pours.server';
import { invalidatePublicPours } from '../pours/public-feed.server';
import { resetHref } from '../site-nav';

const isIntent = (value: unknown): value is ResetIntent => RESET_INTENTS.some((intent) => intent === value);

/**
 * Change or clear a member's taste, posted from `/reset`, then back to it
 * (Post/Redirect/Get). `null` is nobody signed in. Clearing can be tried
 * again: whatever a refusal left is what the next try finds.
 */
export async function handleResetPost(request: Request, url: URL): Promise<string | Response | null> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const session = await oauthSession(request);
  if (!session) return null;
  const form = await request.formData().catch(() => null);
  const intent = form?.get('intent');
  // An open row is not a yes to losing everything: the box in it is.
  if (!form || !isIntent(intent) || (intent === 'everything' && form.get('confirm') !== 'yes')) return `${resetHref}?failed=1`;
  try {
    if (intent === 'avoid') {
      const palate = await getPalateProfile(session, true);
      if (!palate) return `${resetHref}?failed=1`;
      await publishRawPalateRecord(session, { ...palate, aversions: aversionsFrom(form), updatedAt: new Date().toISOString() });
      return `${resetHref}?done=avoid`;
    }
    if (intent === 'memory') {
      await removeRecords(session, await listOwn(session, RECOLLECTION_COLLECTION), null);
      return `${resetHref}?done=memory`;
    }
    const [own, kept] = await Promise.all([listOwn(session, POUR_COLLECTION), getKeptPours(session)]);
    const pours = [...own, ...[...kept.values()].filter((key) => key.venueDid)];
    let done = `${resetHref}?done=${intent}`;
    if (intent === 'pours') {
      const [prior, quiz] = await Promise.all([getPalateProfile(session, true), getLatestElicitation(session, true)]);
      const all = [...kept.keys()];
      if (!(await removeRecords(session, pours, palateWithout(prior, quiz, all, all)))) done += '&stayed=1';
    } else {
      const rest = await Promise.all([RECOLLECTION_COLLECTION, ELICITATION_COLLECTION, PALATE_COLLECTION].map((c) => listOwn(session, c)));
      // The palate last: until the rest is gone there is still a taste to clear.
      await removeRecords(session, [...pours, ...rest.flat()], null);
    }
    invalidatePublicPours();
    return done;
  } catch (e) {
    logError('Could not reset a taste', e);
    return `${resetHref}?failed=1`;
  }
}

/** What there is to change or clear on `/reset`, and how the last one went. `taste` is null when the account can't be read. */
export async function loadResetPage(request: Request, url: URL) {
  const done = url.searchParams.get('done');
  const notice = url.searchParams.has('failed')
    ? { text: copy.failed, error: true }
    : isIntent(done)
      ? { text: done === 'pours' && url.searchParams.has('stayed') ? copy.pours.stayed : copy[done].done, error: false }
      : null;
  const session = await oauthSession(request);
  try {
    if (!session) return { notice, taste: null };
    const [palate, pours, recollections] = await Promise.all([getPalateProfile(session, true), getKeptPours(session), getRecollections(session)]);
    return { notice, taste: { aversions: palate?.aversions ?? null, pours: pours.size, remembered: currentRecollections(recollections).size } };
  } catch (e) {
    logError('Could not read a taste to reset', e);
    return { notice, taste: null };
  }
}
