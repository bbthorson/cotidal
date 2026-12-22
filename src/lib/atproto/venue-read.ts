import { z } from 'zod';
import { MENU_COLLECTION, StrongRefSchema, VENUE_COLLECTION, VenueColorSchema, type VenueColor } from './records';
import { addressLines, readAddress } from './location';
import { photoSrc, type ShownMenuPhoto } from './menu-photo.server';
import { readVenuePhotos } from './venue-photos.server';
import { resolvePublicRepo, type PublicActor, type ReadOptions } from './public-read';
import { domainMatchesHandle } from './venue-verify';
import { drinkOf } from '../drinks/search';
import type { Drink } from '../drinks/data';
import { logError } from '../log';

/** `app.cotidal.venue` is always held at literal rkey `self` in the venue's repo. */
const VENUE_RKEY = 'self';

/**
 * Reading a bar's public `app.cotidal.venue` (at `rkey: self`) and its
 * `currentMenu` (`app.cotidal.menu`) directly from the bar's AT Protocol
 * repository, with no session.
 */

const PublicVenueSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  website: z.string().max(500).optional(),
  hours: z.string().max(500).optional(),
  reservationsUrl: z.string().max(500).optional(),
  socialUrl: z.string().max(500).optional(),
  location: z.unknown().optional(),
  look: z
    .object({
      photo: z.unknown().optional(),
      photoAlt: z.string().max(1000).optional(),
      color: VenueColorSchema.optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  menuStyle: z.enum(['written', 'bespoke']).optional(),
  externalIds: z
    .object({
      osm: z.string().max(64).optional(),
      fsq: z.string().max(64).optional(),
    })
    .optional(),
  currentMenu: z.object({ uri: z.string() }).optional(),
  sharedPours: z.boolean().optional(),
  menuPhotos: z.array(StrongRefSchema).optional().catch(undefined),
  createdAt: z.string().optional(),
});

const PublicMenuItemSchema = z.object({
  drink: z.object({ name: z.string().min(1).max(200) }),
  description: z.string().max(1000).optional(),
  price: z
    .object({
      amount: z.number().int().min(0),
      currency: z.string().length(3),
    })
    .optional(),
});

const PublicMenuSchema = z.object({
  title: z.string().max(200).optional(),
  publishedAt: z.string(),
  sections: z
    .array(
      z.object({
        name: z.string().max(200).optional(),
        items: z.array(PublicMenuItemSchema).max(200),
      })
    )
    .max(40)
    .optional(),
});

export interface PublicMenuItem {
  name: string;
  description: string | null;
  price: { amount: number; currency: string } | null;
  placed: Drink | null;
}

export interface PublicMenuSection {
  name: string | null;
  items: PublicMenuItem[];
}

export interface PublicMenu {
  title: string | null;
  publishedAt: string;
  sections: PublicMenuSection[];
}

/** The id of a photo's blob, whether as a record's JSON holds it or as `@atproto/api` hands it over. */
export function photoCid(photo: unknown): string | null {
  const ref = (photo as { ref?: { $link?: unknown; toString(): string } } | null | undefined)?.ref;
  if (!ref) return null;
  const cid = typeof ref.$link === 'string' ? ref.$link : String(ref);
  return /^[a-z0-9]{20,100}$/i.test(cid) ? cid : null;
}

/** How a bar's own site looks. */
export interface PublicLook {
  photo: { src: string; alt: string | null } | null;
  color: VenueColor | null;
}

export interface PublicVenue {
  name: string;
  description: string | null;
  website: string | null;
  hours?: string | null;
  reservationsUrl?: string | null;
  /** Where it is, a line at a time; empty when it hasn't said. */
  address: string[];
  /** Its page elsewhere, such as Instagram. */
  socialUrl: string | null;
  look: PublicLook;
  menuStyle?: 'written' | 'bespoke' | null;
  externalIds?: { osm?: string; fsq?: string } | null;
  /** True when the venue's website domain matches its bidirectionally verified AT Protocol handle. */
  domainVerified: boolean;
  /** Its bar space is open: a patron may share a pour with it alone. */
  sharedPours: boolean;
  menu: PublicMenu | null;
  /** Patrons' photos of the menu that the bar chose to show, when asked for (`photos: true`). */
  photos: ShownMenuPhoto[];
}

export type PublicVenueResult =
  | { status: 'invalid' }
  | { status: 'not-found' }
  | { status: 'unavailable'; actor: PublicActor | null }
  | { status: 'no-venue'; actor: PublicActor }
  | { status: 'ok'; actor: PublicActor; venue: PublicVenue };

/** Extract `{ collection, rkey }` from an `at://<did>/<collection>/<rkey>` URI belonging to `expectedDid`. */
function parseSameRepoMenuUri(uri: string, expectedDid: string): string | null {
  const prefix = `at://${expectedDid}/${MENU_COLLECTION}/`;
  if (!uri.startsWith(prefix)) return null;
  const rkey = uri.slice(prefix.length);
  return rkey && !rkey.includes('/') ? rkey : null;
}

function safeWebsite(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function readPublicVenue(
  input: string,
  options: ReadOptions = {}
): Promise<PublicVenueResult> {
  const repo = await resolvePublicRepo(input, options);
  if (repo.status !== 'ok') return repo;

  try {
    const { value } = await repo.getRecord(VENUE_COLLECTION, VENUE_RKEY);
    if (!value) return { status: 'no-venue', actor: repo.actor };

    const parsedVenue = PublicVenueSchema.safeParse(value);
    if (!parsedVenue.success) return { status: 'no-venue', actor: repo.actor };

    let menu: PublicMenu | null = null;
    const menuRkey = parsedVenue.data.currentMenu?.uri
      ? parseSameRepoMenuUri(parsedVenue.data.currentMenu.uri, repo.actor.did)
      : null;

    if (menuRkey) {
      const menuRec = await repo.getRecord(MENU_COLLECTION, menuRkey).catch(() => ({ status: 404, value: null }));
      if (menuRec.value) {
        const parsedMenu = PublicMenuSchema.safeParse(menuRec.value);
        if (parsedMenu.success) {
          menu = {
            title: parsedMenu.data.title ?? null,
            publishedAt: parsedMenu.data.publishedAt,
            sections: (parsedMenu.data.sections ?? []).map((sec) => ({
              name: sec.name ?? null,
              items: sec.items.map((item) => ({
                name: item.drink.name,
                description: item.description ?? null,
                price: item.price ?? null,
                placed: drinkOf(item.drink),
              })),
            })),
          };
        }
      }
    }

    const photos = options.photos
      ? await readVenuePhotos(parsedVenue.data.menuPhotos ?? [], { did: repo.actor.did, name: parsedVenue.data.name }, options)
      : [];
    const website = safeWebsite(parsedVenue.data.website);
    const reservationsUrl = safeWebsite(parsedVenue.data.reservationsUrl);
    const address = readAddress(parsedVenue.data.location);
    const look = parsedVenue.data.look;
    const cid = photoCid(look?.photo);
    return {
      status: 'ok',
      actor: repo.actor,
      venue: {
        name: parsedVenue.data.name,
        description: parsedVenue.data.description ?? null,
        website,
        ...(parsedVenue.data.hours ? { hours: parsedVenue.data.hours } : {}),
        ...(reservationsUrl ? { reservationsUrl } : {}),
        address: address ? addressLines(address) : [],
        socialUrl: safeWebsite(parsedVenue.data.socialUrl),
        look: { photo: cid ? { src: photoSrc(repo.actor.did, cid), alt: look?.photoAlt ?? null } : null, color: look?.color ?? null },
        ...(parsedVenue.data.menuStyle ? { menuStyle: parsedVenue.data.menuStyle } : {}),
        ...(parsedVenue.data.externalIds ? { externalIds: parsedVenue.data.externalIds } : {}),
        domainVerified: domainMatchesHandle(website, repo.actor.handle),
        sharedPours: parsedVenue.data.sharedPours === true,
        menu,
        photos,
      },
    };
  } catch (e) {
    logError('readPublicVenue', e);
    return { status: 'unavailable', actor: repo.actor };
  }
}
