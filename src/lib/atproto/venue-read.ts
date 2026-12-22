import { z } from 'zod';
import { MENU_COLLECTION, StrongRefSchema, VENUE_COLLECTION } from './records';
import type { ShownMenuPhoto } from './menu-photo.server';
import { readVenuePhotos } from './venue-photos.server';
import { resolvePublicRepo, type PublicActor, type ReadOptions, type PublicRepoResult } from './public-read';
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
  location: z.unknown().optional(),
  reservationsUrl: z.string().max(500).optional(),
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

export interface PublicVenue {
  name: string;
  description: string | null;
  website: string | null;
  hours?: string | null;
  address?: string[];
  reservationsUrl?: string | null;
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

const PublicAddressSchema = z.object({
  $type: z.literal('community.lexicon.location.address'),
  street: z.string().max(300).optional(),
  locality: z.string().max(200).optional(),
  region: z.string().max(100).optional(),
  postalCode: z.string().max(40).optional(),
});

function addressLines({ street, locality, region, postalCode }: z.infer<typeof PublicAddressSchema>) {
  return [street?.trim(), [locality?.trim(), [region?.trim(), postalCode?.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ')]
    .filter((line): line is string => !!line);
}

export async function readPublicVenue(
  input: string,
  options: ReadOptions = {}
): Promise<PublicVenueResult> {
  const repo = await resolvePublicRepo(input, options);
  return repo.status === 'ok' ? readVenueRecords(repo, options) : repo;
}

/** Project a venue and its own menu from any record reader, including an offline preview. */
export async function readVenueRecords(
  repo: Pick<Extract<PublicRepoResult, { status: 'ok' }>, 'actor' | 'getRecord'>,
  options: ReadOptions = {}
): Promise<PublicVenueResult> {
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
    const parsedAddress = PublicAddressSchema.safeParse(parsedVenue.data.location);
    const address = parsedAddress.success ? addressLines(parsedAddress.data) : [];
    return {
      status: 'ok',
      actor: repo.actor,
      venue: {
        name: parsedVenue.data.name,
        description: parsedVenue.data.description ?? null,
        website,
        ...(address.length ? { address } : {}),
        ...(parsedVenue.data.hours ? { hours: parsedVenue.data.hours } : {}),
        ...(reservationsUrl ? { reservationsUrl } : {}),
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
