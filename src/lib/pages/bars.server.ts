import { barLook as lookCopy, barPhotos as photosCopy, barPublish as copy, barSpace as spaceCopy, publicSafety } from '../copy';
import type { Account } from '../atproto/session';
import { oauthSession } from '../atproto/session';
import { beginConsent, grantsVenuePublishing, readGrantedScope, scopedConsentEnabled, VENUE_PUBLISH_SCOPES } from '../atproto/consent';
import { getAuth } from '../atproto/auth';
import {
  addStaff,
  barSpaceStore,
  openBarSpace,
  readBarSpace,
  removeStaff,
  type BarSpaceState,
  type BarSpaceStore,
  type OpenBarSpaceResult,
  type StaffChangeResult,
} from '../atproto/bar-space.server';
import { parseActor, resolvePublicRepo } from '../atproto/public-read';
import { VENUE_BAR_SCOPE } from '../atproto/spaces';
import { photoSrc, type ShownMenuPhoto } from '../atproto/menu-photo.server';
import { ADDRESS_FIELDS, readAddress, type PostalAddress } from '../atproto/location';
import { lookStore, saveLook, type LookResult } from '../atproto/venue-look.server';
import { photoCid } from '../atproto/venue-read';
import { colorFromHex, DEFAULT_SITE_COLOR, hexFromColor } from '../venue-look';
import { addVenuePhoto, readVenuePhotos, removeVenuePhoto, venuePhotoStore, type AddPhotoResult, type VenuePhotoStore } from '../atproto/venue-photos.server';
import { publishVenueAndMenu, readOwnBar, type OwnBar } from '../atproto/venue-publish';
import { verifyVenueDomain } from '../atproto/venue-verify';
import { barSiteHref, barsHref, osmEditHref, sharedPoursHref, signIn } from '../site-nav';
import { logError } from '../log';

/**
 * `/bars` on the server (src/pages/bars.astro draws what this returns: the
 * dashboard when there is a `site`, the pitch when there isn't).
 *
 * The page is one plain POST form per action, told apart by `intent`:
 * - none: claim a bar, or change its details: write `app.cotidal.venue` and
 *   its menu. The form opens with what the bar has saved, so saving it changes
 *   only what was changed. A website is optional, and checked to name this
 *   account when given; a bar without one is claimed but not verified;
 * - `look`: the bar's own photo and colour (`venue-look.server.ts`);
 * - `grant-publish`: sign in again asking for the scopes a claim writes with;
 * - `space`: open the bar's `app.cotidal.bar` space;
 * - `staff-add`, `staff-remove`: change who may read what patrons share;
 * - `photo-add`, `photo-remove`: choose which patrons' menu photos the bar's
 *   page shows (`venue-photos.server.ts`).
 * The space and staff need `VENUE_BAR_SCOPE`, which no sign-in asks for: the
 * first time, the bar signs in again for it and comes back to `#space`.
 */

type Member = Extract<Account, { kind: 'member' }>;
type Session = NonNullable<Awaited<ReturnType<typeof oauthSession>>>;

export interface Notice {
  tone: 'alert' | 'status';
  text: string;
}

/** The claim form's fields, as typed (or prefilled from the address). */
export interface VenueValues extends PostalAddress {
  name: string;
  description: string;
  website: string;
  hours: string;
  reservationsUrl: string;
  socialUrl: string;
  menuStyle: 'written' | 'bespoke';
  osmId: string;
  fsqId: string;
  menuTitle: string;
  menuLines: string;
  /** The version of the bar's record the form was opened on; empty when there was none. */
  revision: string;
}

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

/** What `/bars#site` draws. */
export interface BarSiteView {
  /** As saved, whatever is typed in the form. */
  name: string;
  /** How many drinks its saved menu lists. */
  drinks: number;
  /** It has no printed menu. */
  bespoke: boolean;
  /** The address the bar gives out. */
  url: string;
  photo: { src: string; alt: string } | null;
  /** As a colour field takes it. */
  color: string;
  /** Its place in OpenStreetMap's editor, when the claim named it. */
  osmEdit: string | null;
}

/** What `/bars#photos` draws. */
export interface BarPhotosView {
  shown: ShownMenuPhoto[];
  /** Approved, but gone or not answering: listed by address, so they can still be removed. */
  unreadable: string[];
}

const PHOTO_INTENTS = ['photo-add', 'photo-remove'];
const SPACE_INTENTS = ['space', 'staff-add', 'staff-remove'];

/** The claim form as a link prefills it (`/bars?name=…&website=…`, from a bar's page). */
export function prefilledValues(params: URLSearchParams): VenueValues {
  return {
    name: (params.get('name') ?? '').trim().slice(0, 200),
    description: '',
    website: (params.get('website') ?? '').trim().slice(0, 500),
    hours: (params.get('hours') ?? '').trim().slice(0, 500),
    reservationsUrl: '',
    socialUrl: '',
    street: '',
    locality: '',
    region: '',
    postalCode: '',
    country: '',
    menuStyle: 'written',
    osmId: (params.get('osm') ?? '').trim().slice(0, 64),
    fsqId: (params.get('fsq') ?? '').trim().slice(0, 64),
    menuTitle: '',
    menuLines: '',
    revision: '',
  };
}

/** The claim form as a claimed bar's records fill it. */
export function savedValues({ venue, menu, revision }: OwnBar): VenueValues | null {
  if (!venue) return null;
  const address = readAddress(venue.location);
  return {
    name: venue.name,
    description: venue.description ?? '',
    website: venue.website ?? '',
    hours: venue.hours ?? '',
    reservationsUrl: venue.reservationsUrl ?? '',
    socialUrl: venue.socialUrl ?? '',
    street: address?.street ?? '',
    locality: address?.locality ?? '',
    region: address?.region ?? '',
    postalCode: address?.postalCode ?? '',
    country: address?.country ?? '',
    menuStyle: venue.menuStyle === 'bespoke' ? 'bespoke' : 'written',
    osmId: venue.externalIds?.osm ?? '',
    fsqId: venue.externalIds?.fsq ?? '',
    menuTitle: menu?.title ?? '',
    menuLines: menu?.lines ?? '',
    revision: revision ?? '',
  };
}

/** The claim form as posted. */
export function postedValues(form: FormData): VenueValues {
  const field = (name: string) => String(form.get(name) ?? '').trim();
  return {
    name: field('name'),
    description: field('description'),
    website: field('website'),
    hours: field('hours'),
    reservationsUrl: field('reservationsUrl'),
    socialUrl: field('socialUrl'),
    street: field('street'),
    locality: field('locality'),
    region: field('region'),
    postalCode: field('postalCode'),
    country: field('country').toUpperCase(),
    menuStyle: field('menuStyle') === 'bespoke' ? 'bespoke' : 'written',
    osmId: field('osmId'),
    fsqId: field('fsqId'),
    menuTitle: field('menuTitle'),
    menuLines: field('menuLines'),
    revision: field('revision'),
  };
}

const isHttp = (url: string) => /^https?:\/\//i.test(url);

/** What is wrong with a claim before anything is checked on the network; `null` if nothing. */
export function claimError(values: VenueValues): string | null {
  if (!values.name) return copy.needName;
  if (values.website && !isHttp(values.website)) return copy.invalidWebsite;
  if (values.reservationsUrl && !isHttp(values.reservationsUrl)) return copy.invalidReservations;
  if (values.socialUrl && !isHttp(values.socialUrl)) return copy.invalidSocial;
  if (values.country ? !/^[A-Z]{2}$/.test(values.country) : ADDRESS_FIELDS.some((key) => values[key])) return copy.needCountry;
  return null;
}

/** Opening the space, said. */
export function openedNotice(result: Exclude<OpenBarSpaceResult, 'no-grant'>): Notice {
  if (result === 'opened') return { tone: 'status', text: spaceCopy.opened };
  return { tone: 'alert', text: result === 'no-venue' ? spaceCopy.noVenue : spaceCopy.unsupported };
}

/** A staff change, said; `label` names who was added. */
export function staffNotice(result: Exclude<StaffChangeResult, 'no-grant'>, label: string): Notice {
  switch (result) {
    case 'added':
      return { tone: 'status', text: spaceCopy.staffAdded(label) };
    case 'removed':
      return { tone: 'status', text: spaceCopy.staffRemoved };
    case 'no-space':
      return { tone: 'alert', text: spaceCopy.staffNeedsSpace };
    case 'refused':
      return { tone: 'alert', text: spaceCopy.staffRefused };
    default:
      return { tone: 'alert', text: spaceCopy.staffInvalid };
  }
}

/** Choosing a photo, said. */
export function photoNotice(result: AddPhotoResult): Notice {
  if (result === 'added') return { tone: 'status', text: photosCopy.added };
  const why = {
    'no-venue': photosCopy.noVenue,
    'bad-link': photosCopy.badLink,
    'not-found': photosCopy.notFound,
    unavailable: photosCopy.unavailable,
    'not-allowed': photosCopy.notAllowed,
    full: photosCopy.full,
  } as const;
  return { tone: 'alert', text: why[result] };
}

/** Saving the look, said. */
export function lookNotice(result: LookResult): Notice {
  if (result === 'saved') return { tone: 'status', text: lookCopy.saved };
  const why = { 'too-big': lookCopy.tooBig, 'not-a-photo': lookCopy.notAPhoto, unavailable: lookCopy.photosOff } as const;
  return { tone: 'alert', text: why[result] };
}

/** `intent=look`. */
async function handleLook(session: Session, form: FormData): Promise<Notice> {
  const file = form.get('photo');
  const hex = String(form.get('color') ?? '').toLowerCase();
  try {
    return lookNotice(
      await saveLook(lookStore(session), {
        photo: file instanceof File && file.size > 0 ? file : null,
        removePhoto: form.get('removePhoto') === 'yes',
        photoAlt: String(form.get('photoAlt') ?? ''),
        // A colour field always sends a colour: the one it starts on means none was chosen.
        color: hex === DEFAULT_SITE_COLOR ? null : colorFromHex(hex),
      })
    );
  } catch (e) {
    logError('Could not change the bar’s look', e);
    return { tone: 'alert', text: lookCopy.failed };
  }
}

/** A claimed bar's site, for the section that links to it and changes how it looks. */
function readSiteSection(member: Member | null, ownBar: OwnBar | null, url: URL): BarSiteView | null {
  const venue = ownBar?.venue;
  if (!member || !venue) return null;
  const cid = photoCid(venue.look?.photo);
  return {
    name: venue.name,
    drinks: (ownBar.menu?.lines ?? '').split('\n').filter((line) => line.trim() && !line.trim().startsWith('##')).length,
    bespoke: venue.menuStyle === 'bespoke',
    url: new URL(barSiteHref(member), url).toString(),
    photo: cid ? { src: photoSrc(member.did, cid), alt: venue.look?.photoAlt ?? '' } : null,
    color: venue.look?.color ? hexFromColor(venue.look.color) : DEFAULT_SITE_COLOR,
    osmEdit: osmEditHref(venue.externalIds?.osm),
  };
}

/** `intent=photo-add` or `photo-remove`. */
async function handlePhotoIntent(store: VenuePhotoStore, intent: string, form: FormData): Promise<{ notice: Notice; photoInput: string }> {
  const link = String(form.get('post') ?? '').trim().slice(0, 1000);
  try {
    if (intent === 'photo-remove') {
      await removeVenuePhoto(store, link);
      return { notice: { tone: 'status', text: photosCopy.removed }, photoInput: '' };
    }
    const result = await addVenuePhoto(store, link);
    return { notice: photoNotice(result), photoInput: result === 'added' ? '' : link };
  } catch (e) {
    logError('Could not change the bar’s photos', e);
    return { notice: { tone: 'alert', text: photosCopy.failed }, photoInput: intent === 'photo-add' ? link : '' };
  }
}

/** The photos section as it stands, after any change. */
async function readPhotoSection(member: Member | null, venue: OwnBar['venue']): Promise<BarPhotosView | null> {
  if (!member || !venue) return null;
  const refs = venue.menuPhotos ?? [];
  const shown = await readVenuePhotos(refs, { did: member.did, name: venue.name });
  return {
    shown,
    unreadable: refs.map((ref) => ref.uri).filter((uri) => !shown.some((photo) => photo.ref.uri === uri)),
  };
}

const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

/** Off to sign in again asking for `VENUE_BAR_SCOPE`, then back to `#space`; `null` if it couldn't start. */
async function stepUp(request: Request, did: string): Promise<Response | null> {
  const auth = await getAuth();
  const started = auth ? await auth.authorize(request, { handle: did, extraScope: VENUE_BAR_SCOPE, returnTo: `${barsHref}#space` }) : null;
  if (started?.ok) {
    const headers = new Headers({ Location: started.url });
    for (const cookie of started.cookies) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 303, headers });
  }
  if (started) logError(`Could not start the bar-scope sign-in (${started.error})`, started.cause);
  return null;
}

interface SpaceOutcome {
  response?: Response;
  notice?: Notice;
  /** The staff field as it should read afterwards. */
  staffInput: string;
}

/** `intent=space`, `staff-add` or `staff-remove`. */
export async function handleSpaceIntent(
  request: Request,
  member: Member,
  store: BarSpaceStore,
  intent: string,
  form: FormData
): Promise<SpaceOutcome> {
  const needsGrant = async (): Promise<SpaceOutcome> => {
    const response = await stepUp(request, member.did);
    return response ? { response, staffInput } : { notice: { tone: 'alert', text: spaceCopy.signInFailed }, staffInput };
  };
  let staffInput = '';
  try {
    if (intent === 'space') {
      const result = await openBarSpace(store);
      return result === 'no-grant' ? await needsGrant() : { notice: openedNotice(result), staffInput };
    }
    let staffDid: string | null = null;
    let staffLabel = '';
    if (intent === 'staff-add') {
      staffInput = String(form.get('staff') ?? '').trim().slice(0, 253);
      const actor = parseActor(staffInput);
      const found = actor ? await resolvePublicRepo(actor) : null;
      if (found?.status !== 'ok') {
        return { notice: { tone: 'alert', text: found?.status === 'unavailable' ? spaceCopy.staffLookupFailed : spaceCopy.staffNotFound }, staffInput };
      }
      staffDid = found.actor.did;
      staffLabel = found.actor.handle ? `@${found.actor.handle}` : publicSafety.unidentified;
    } else {
      staffDid = String(form.get('did') ?? '').trim();
      if (!staffDid) return { staffInput };
    }
    const result = intent === 'staff-add' ? await addStaff(store, staffDid) : await removeStaff(store, staffDid);
    if (result === 'no-grant') return await needsGrant();
    return { notice: staffNotice(result, staffLabel), staffInput: result === 'added' ? '' : staffInput };
  } catch (e) {
    logError('Could not change the bar space', e);
    return { notice: { tone: 'alert', text: spaceCopy.failed }, staffInput };
  }
}

/** `?published=1`: just saved, and told so beside the bar's site. */
const PUBLISHED_PARAM = 'published';

/** A claim: check it, verify a website names this account, then write it and show the bar its site. */
export async function handleClaim(
  member: Member,
  session: Session | null,
  values: VenueValues,
  canPublishVenue: boolean
): Promise<{ response: Response } | { error: string; changed?: boolean }> {
  if (!canPublishVenue) return { error: copy.allowPublishingHint };
  const invalid = claimError(values);
  if (invalid) return { error: invalid };
  const check = values.website ? await verifyVenueDomain(values.website, member.did, member.handle) : null;
  if (check && !check.ok) {
    if (check.reason === 'invalid-url') return { error: copy.invalidWebsite };
    if (check.reason === 'unavailable') return { error: copy.domainCheckFailed };
    return { error: copy.domainMismatch(check.domain ?? values.website, member.did) };
  }
  if (!session) return { response: seeOther(signIn.href) };
  try {
    const { osmId, fsqId, revision, street, locality, region, postalCode, country, ...details } = values;
    const result = await publishVenueAndMenu(
      session,
      { ...details, externalIds: { osm: osmId, fsq: fsqId }, address: { street, locality, region, postalCode, country } },
      revision || null
    );
    if (result === 'changed') return { error: copy.changedElsewhere, changed: true };
    return { response: seeOther(`${barsHref}?${PUBLISHED_PARAM}=1#site`) };
  } catch (e) {
    logError('Could not publish venue', e);
    return { error: copy.publishFailed };
  }
}

/** The space section as it stands, after any change: its state, and the staff by handle. */
async function readSpaceSection(member: Member | null, store: BarSpaceStore | null) {
  let spaceState: BarSpaceState | null = null;
  if (store) {
    try {
      spaceState = await readBarSpace(store);
    } catch (e) {
      logError('Could not read the bar space', e);
    }
  }
  // A DID stands in when a handle doesn't resolve.
  const staffRows =
    spaceState?.status === 'open' && spaceState.manage
      ? await Promise.all(
          spaceState.staff.map(async (m) => {
            const found = await resolvePublicRepo(m.did).catch(() => null);
            return { did: m.did, label: found?.status === 'ok' && found.actor.handle ? `@${found.actor.handle}` : publicSafety.unidentified };
          })
        )
      : [];
  // Staff name the bar they read by its handle, if it has one.
  const staffLink =
    member && spaceState?.status === 'open' ? `${sharedPoursHref}?bar=${encodeURIComponent(member.handle ?? member.did)}` : null;
  return { spaceState, staffRows, staffLink };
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
