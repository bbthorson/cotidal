import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { parsePostLink, readMenuPhoto, type MenuPhotoResult, type PostAddress, type ShownMenuPhoto } from './menu-photo.server';
import { MAX_MENU_PHOTOS, VENUE_COLLECTION, VenueRecordSchema, type StrongRef, type VenueRecord } from './records';
import type { ReadOptions } from './public-read';
import { updateVenueRecord } from './venue-publish';
import { SELF_RKEY } from './vocab';

/**
 * The menu photos a claimed bar shows: patrons' posts it has approved, one by
 * one, kept as references on its own venue record. The rules for what may be
 * shown are here, checked when the bar approves a photo and again each time
 * its page is drawn, because the post is someone else's to change.
 */

/** Two names for one bar: the same letters, or one inside the other (Attaboy, Attaboy NYC). */
function sameBar(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  if (x === y) return x.length > 0;
  return Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x));
}

/** The photographer agreed to be shown by *this* bar: by its account if they named one, else by its name. */
export function mayShow(about: Extract<MenuPhotoResult, { status: 'ok' }>['about'], bar: { did: string; name: string }): boolean {
  const { did, name } = about.venue.entity;
  return about.venueMayShow && (did ? did === bar.did : sameBar(name, bar.name));
}

/** The approved photos that can still be shown, in the bar's order. */
export async function readVenuePhotos(
  refs: readonly StrongRef[],
  bar: { did: string; name: string },
  options: ReadOptions = {}
): Promise<ShownMenuPhoto[]> {
  const read = await Promise.all(
    refs.slice(0, MAX_MENU_PHOTOS).map(async (ref) => {
      const at = parsePostLink(ref.uri);
      const found = at ? await readMenuPhoto(at, options) : null;
      // The very version the bar approved: a post changed since is not what it agreed to show.
      return found?.status === 'ok' && found.photo.ref.cid === ref.cid && mayShow(found.about, bar) ? found.photo : null;
    })
  );
  return read.filter((photo) => photo !== null);
}

/** The bar's own venue record, as far as choosing photos needs it. */
export interface VenuePhotoStore {
  did: string;
  readVenue(): Promise<VenueRecord | null>;
  writePhotos(change: (photos: readonly StrongRef[]) => StrongRef[]): Promise<unknown>;
}

export function venuePhotoStore(session: OAuthSession): VenuePhotoStore {
  const agent = new Agent(session);
  return {
    did: session.did,
    readVenue: async () => {
      const res = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: VENUE_COLLECTION, rkey: SELF_RKEY }).catch(() => null);
      return VenueRecordSchema.safeParse(res?.data.value).data ?? null;
    },
    writePhotos: (change) =>
      updateVenueRecord(agent, session.did, ({ menuPhotos = [], ...venue }) => {
        const next = change(menuPhotos);
        return next.length > 0 ? { ...venue, menuPhotos: next } : venue;
      }),
  };
}

export type AddPhotoResult =
  | 'added'
  | 'no-venue'
  /** Not a link to a Bluesky post. */
  | 'bad-link'
  | 'not-found'
  | 'unavailable'
  /** Posted for another bar, or without agreeing to be shown. */
  | 'not-allowed'
  | 'full';

/** Show a patron's photo on the bar's page, by the link to its post. */
export async function addVenuePhoto(
  store: VenuePhotoStore,
  link: string,
  read: (at: PostAddress) => Promise<MenuPhotoResult> = readMenuPhoto
): Promise<AddPhotoResult> {
  const at = parsePostLink(link);
  if (!at) return 'bad-link';
  const venue = await store.readVenue();
  if (!venue) return 'no-venue';
  const found = await read(at);
  if (found.status !== 'ok') return found.status;
  if (!mayShow(found.about, { did: store.did, name: venue.name })) return 'not-allowed';
  const { ref } = found.photo;
  const others = (photos: readonly StrongRef[]) => photos.filter((p) => p.uri !== ref.uri);
  if (others(venue.menuPhotos ?? []).length >= MAX_MENU_PHOTOS) return 'full';
  await store.writePhotos((photos) => [ref, ...others(photos)]);
  return 'added';
}

/** Stop showing one. The post stays its author's. */
export async function removeVenuePhoto(store: VenuePhotoStore, uri: string): Promise<void> {
  await store.writePhotos((photos) => photos.filter((p) => p.uri !== uri));
}
