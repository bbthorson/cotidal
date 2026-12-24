import { getAuth } from '../atproto/auth';
import { barSpaceStore, type BarSpaceState } from '../atproto/bar-space.server';
import { beginConsent, grantsVenuePublishing, readGrantedScope, scopedConsentEnabled, VENUE_PUBLISH_SCOPES } from '../atproto/consent';
import { oauthSession, type Account } from '../atproto/session';
import { venuePhotoStore } from '../atproto/venue-photos.server';
import { readOwnBar } from '../atproto/venue-publish';
import { barPublish as copy, barSpace as spaceCopy, publicSafety } from '../copy';
import { logError } from '../log';
import { barsHref, signIn } from '../site-nav';
import { handleClaim, postedValues, prefilledValues, PUBLISHED_PARAM, savedValues, type VenueValues } from './bars-claim.server';
import { handleLook, readSiteSection, type BarSiteView } from './bars-look.server';
import { handlePhotoIntent, PHOTO_INTENTS, readPhotoSection, type BarPhotosView } from './bars-photos.server';
import { seeOther, type Notice } from './bars-shared.server';
import { handleSpaceIntent, readSpaceSection, SPACE_INTENTS } from './bars-space.server';

/**
 * `/bars` on the server (src/pages/bars.astro draws what this returns: the
 * dashboard when there is a `site`, the pitch when there isn't).
 *
 * The page is one plain POST form per action, told apart by `intent`:
 * - none (`bars-claim.server.ts`): claim a bar, or change its details: write `app.cotidal.venue` and
 *   its menu. The form opens with what the bar has saved, so saving it changes
 *   only what was changed. A website is optional, and checked to name this
 *   account when given; a bar without one is claimed but not verified;
 * - `look`: the bar's own photo and colour (`bars-look.server.ts`);
 * - `grant-publish`: sign in again asking for the scopes a claim writes with;
 * - `space`: open the bar's `app.cotidal.bar` space;
 * - `staff-add`, `staff-remove`: change who may read what patrons share
 *   (`bars-space.server.ts`);
 * - `photo-add`, `photo-remove`: choose which patrons' menu photos the bar's
 *   page shows (`bars-photos.server.ts`).
 * The space and staff need `VENUE_BAR_SCOPE`, which no sign-in asks for: the
 * first time, the bar signs in again for it and comes back to `#space`.
 */

/** What `bars.astro` draws. */
export interface BarsView {
  /** The claim form's error, if it has one. */
  error: string | null;
  values: VenueValues;
  /** The bar's saved details couldn't be read, so the form isn't offered: it would open blank and save over them. */
  detailsUnavailable: boolean;
  /** A claimed bar's site and how it looks; null when this isn't a claimed bar. */
  site: BarSiteView | null;
  siteNotice: Notice | null;
  /** Whether this session may write a venue and its menu (always, without scoped consent). */
  canPublishVenue: boolean;
  /** The outcome of a space or staff change, said above the space section. */
  spaceNotice: Notice | null;
  /** A handle typed to add as staff, kept when adding it failed. */
  staffInput: string;
  spaceState: BarSpaceState | null;
  /** The staff, by handle where one resolves. */
  staffRows: { did: string; label: string }[];
  /** Where staff read what was shared with this bar, once its space is open. */
  staffLink: string | null;
  /** The bar's menu photos; null when this isn't a claimed bar. */
  photos: BarPhotosView | null;
  photoNotice: Notice | null;
  /** A post link that could not be added, kept to correct. */
  photoInput: string;
  /** Who is signed in, as the page names them. */
  actorLabel: string;
}

/** `/bars`, read or posted: a redirect, or what the page draws. */
export async function loadBarsPage(request: Request, url: URL, account: Account): Promise<Response | BarsView> {
  const member = account.kind === 'member' ? account : null;
  const form = request.method === 'POST' && member ? await request.formData() : null;
  const intent = String(form?.get('intent') ?? '');

  let error: string | null = null;
  let posted: VenueValues | null = null;
  let changed = false;
  let siteNotice: Notice | null = null;
  let spaceNotice: Notice | null = null;
  let staffInput = '';

  const session = member ? await oauthSession(request) : null;
  const scoped = await scopedConsentEnabled();
  const granted = scoped && session ? await readGrantedScope(session) : '';
  const canPublishVenue =
    !scoped || grantsVenuePublishing(granted);

  if (intent === 'grant-publish' && scoped && session) {
    const auth = await getAuth();
    // Back to the same claim, with what the link had filled in.
    const destination = new URL(barsHref, url);
    for (const key of ['name', 'website', 'hours', 'osm', 'fsq']) {
      const value = url.searchParams.get(key);
      if (value) destination.searchParams.set(key, value.slice(0, 500));
    }
    const response = auth && (await beginConsent(auth, request, session, VENUE_PUBLISH_SCOPES, `${destination.pathname}${destination.search}#claim`));
    if (response) return response;
    error = spaceCopy.signInFailed;
  }

  const store = session ? barSpaceStore(session) : null;
  const photoStore = session ? venuePhotoStore(session) : null;
  let changedPhotos: Notice | null = null;
  let photoInput = '';

  if (form && member && SPACE_INTENTS.includes(intent)) {
    if (!store) return seeOther(signIn.href);
    const outcome = await handleSpaceIntent(request, member, store, intent, form);
    if (outcome.response) return outcome.response;
    spaceNotice = outcome.notice ?? null;
    staffInput = outcome.staffInput;
  } else if (form && member && intent === 'look') {
    if (!session) return seeOther(signIn.href);
    siteNotice = canPublishVenue ? await handleLook(session, form) : { tone: 'alert', text: copy.allowPublishingHint };
  } else if (form && member && PHOTO_INTENTS.includes(intent)) {
    if (!photoStore) return seeOther(signIn.href);
    const outcome = canPublishVenue
      ? await handlePhotoIntent(photoStore, intent, form)
      : { notice: { tone: 'alert' as const, text: copy.allowPublishingHint }, photoInput: '' };
    changedPhotos = outcome.notice;
    photoInput = outcome.photoInput;
  } else if (form && member && intent !== 'grant-publish') {
    posted = postedValues(form);
    const outcome = await handleClaim(member, session, posted, canPublishVenue);
    if ('response' in outcome) return outcome.response;
    error = outcome.error;
    changed = outcome.changed ?? false;
  }

  const ownBar = session
    ? await readOwnBar(session).catch((e) => {
        logError('Could not read the bar’s own records', e);
        return null;
      })
    : null;
  const venue = ownBar?.venue ?? null;
  if (venue && !form && url.searchParams.has(PUBLISHED_PARAM)) siteNotice = { tone: 'status', text: copy.published };
  let values = posted ?? (ownBar && savedValues(ownBar)) ?? prefilledValues(url.searchParams);
  // Told that it changed elsewhere, publishing again is the bar's own choice to replace it.
  if (changed) values = { ...values, revision: ownBar?.revision ?? '' };

  const [space, photos] = await Promise.all([readSpaceSection(member, store), readPhotoSection(member, venue)]);
  return {
    error,
    values,
    detailsUnavailable: session !== null && ownBar === null,
    site: readSiteSection(member, ownBar, url),
    siteNotice,
    canPublishVenue,
    spaceNotice,
    staffInput,
    ...space,
    photos,
    photoNotice: changedPhotos,
    photoInput,
    actorLabel: member ? (member.handle ? `@${member.handle}` : publicSafety.unidentified) : '',
  };
}
