import { preserveRecordFields, readRecordForUpdate } from './record-update';
import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import {
  MENU_COLLECTION,
  MenuRecordSchema,
  VENUE_COLLECTION,
  VenueRecordSchema,
  type MenuRecord,
  type VenueRecord,
} from './records';
import { extractMenuPrice, parseSectionHeader, splitMenuLine } from '../drinks/ingredient-match';
import { readPrice, showPrice } from '../drinks/menu-price';
import { addressLocation, readAddress, type PostalAddress } from './location';

const VENUE_RKEY = 'self';

/** Change one thing about a bar's venue record, leaving the rest as it stands. */
export async function updateVenueRecord(agent: Agent, did: string, change: (venue: VenueRecord) => VenueRecord) {
  const current = await readRecordForUpdate(agent, did, VENUE_COLLECTION, VENUE_RKEY);
  if (!current) throw new Error('The venue record no longer exists');
  const next = VenueRecordSchema.parse(change(VenueRecordSchema.parse(current.value)));
  return agent.com.atproto.repo.putRecord({
    repo: did,
    collection: VENUE_COLLECTION,
    rkey: VENUE_RKEY,
    ...(current.cid ? { swapRecord: current.cid } : {}),
    record: preserveRecordFields(current.value, next, Object.keys(VenueRecordSchema.shape)),
  });
}

/** The claim form's fields that go on the record. What is left out is taken off it. */
export interface VenueDetails {
  name: string;
  description?: string;
  website?: string;
  hours?: string;
  reservationsUrl?: string;
  socialUrl?: string;
  menuStyle?: 'written' | 'bespoke';
  externalIds?: { osm?: string; fsq?: string };
  address?: PostalAddress;
}

export interface PublishVenueInput extends VenueDetails {
  menuTitle?: string;
  menuLines?: string;
}

/** A menu as the form takes it: `## Section`, then one `Name — ingredients $14` per line. */
export function menuLinesOf(menu: Pick<MenuRecord, 'sections'>): string {
  const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
  return (menu.sections ?? [])
    .map(({ name, items }) =>
      [
        ...(name ? [`## ${flat(name)}`] : []),
        ...items.map((item) => {
          const price = item.price ? showPrice(item.price) : null;
          return `${flat(item.drink.name)}${item.description ? ` — ${flat(item.description)}` : ''}${price ? ` ${price}` : ''}`;
        }),
      ].join('\n')
    )
    .join('\n\n');
}

/**
 * The menu lines as an immutable `app.cotidal.menu` record, with the sections
 * and prices they give, or null when they name no drink. `country` says whose
 * dollars a `$` is.
 */
export function buildMenuRecord(
  did: string,
  input: { venueName: string; title?: string; lines: string; country?: string },
  now: Date = new Date()
): MenuRecord | null {
  type Section = NonNullable<MenuRecord['sections']>[number];
  const sections: Section[] = [{ items: [] }];
  for (const line of input.lines.split(/\r?\n/)) {
    const header = parseSectionHeader(line);
    if (header) {
      sections.push({ name: header, items: [] });
      continue;
    }
    const { name, description } = splitMenuLine(line);
    if (!name) continue;
    const printed = extractMenuPrice(line);
    const price = printed ? readPrice(printed, input.country) : null;
    sections[sections.length - 1].items.push({ drink: { name }, ...(description ? { description } : {}), ...(price ? { price } : {}) });
  }
  const filled = sections.filter((section) => section.items.length > 0);
  if (filled.length === 0) return null;

  const iso = now.toISOString();
  return MenuRecordSchema.parse({
    $type: MENU_COLLECTION,
    venue: { entity: { name: input.venueName.trim(), did } },
    ...(input.title?.trim() ? { title: input.title.trim() } : {}),
    publishedAt: iso,
    sections: filled,
    createdAt: iso,
  });
}

/**
 * The `app.cotidal.venue` record (`rkey: self`) for what the form says. The
 * form speaks for its own fields; whatever else `prior` holds (the bar's
 * look, its photos, its space, when it was claimed) stays as it was.
 */
export function buildVenueRecord(
  input: VenueDetails,
  currentMenu?: VenueRecord['currentMenu'],
  prior?: VenueRecord | null,
  now: Date = new Date()
): VenueRecord {
  const osm = input.externalIds?.osm?.trim();
  const fsq = input.externalIds?.fsq?.trim();
  const address = input.address ? addressLocation(input.address) : null;
  // The form shows an address and nothing else: a point on the map from another app is not its to remove.
  const location = address ?? (prior?.location && !readAddress(prior.location) ? prior.location : undefined);
  const text = (value: string | undefined) => value?.trim() || undefined;
  const record = {
    ...prior,
    $type: VENUE_COLLECTION,
    name: input.name.trim(),
    description: text(input.description),
    location,
    website: text(input.website),
    hours: text(input.hours),
    reservationsUrl: text(input.reservationsUrl),
    socialUrl: text(input.socialUrl),
    menuStyle: input.menuStyle,
    externalIds: osm || fsq ? { ...(osm ? { osm } : {}), ...(fsq ? { fsq } : {}) } : undefined,
    currentMenu,
    createdAt: prior?.createdAt ?? now.toISOString(),
  };
  // Absent, not undefined: a record holds only what was said.
  return VenueRecordSchema.parse(Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)));
}

/** A bar's own records as they stand: what its form opens with, and what publishing it changes. */
export interface OwnBar {
  venue: VenueRecord | null;
  /** The venue record's version; null when there is none. */
  revision: string | null;
  menu: { title: string; lines: string } | null;
}

/** Read them. Throws when a server doesn't answer, so a failed read is never taken for an empty bar. */
export async function readOwnBar(session: OAuthSession, agent = new Agent(session)): Promise<OwnBar> {
  const current = await readRecordForUpdate(agent, session.did, VENUE_COLLECTION, VENUE_RKEY);
  const venue = VenueRecordSchema.safeParse(current?.value).data ?? null;
  const rkey = venue?.currentMenu?.uri?.split(`at://${session.did}/${MENU_COLLECTION}/`)[1];
  const read = rkey ? await readRecordForUpdate(agent, session.did, MENU_COLLECTION, rkey) : null;
  const menu = MenuRecordSchema.safeParse(read?.value).data;
  return { venue, revision: current?.cid ?? null, menu: menu ? { title: menu.title ?? '', lines: menuLinesOf(menu) } : null };
}

const sameLines = (a: string, b: string) => {
  const tidy = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n');
  return tidy(a) === tidy(b);
};

/**
 * Write what the form says: the venue record at `rkey: self`, and a new menu
 * snapshot when the menu changed. An unchanged menu keeps its snapshot, and
 * one left empty comes off the bar's page, its record kept.
 *
 * `revision` is the version the form was opened on. If the record has moved
 * on since, nothing is written: the form would put back what it was opened with.
 */
export async function publishVenueAndMenu(
  session: OAuthSession,
  input: PublishVenueInput,
  revision: string | null,
  now: Date = new Date()
): Promise<'published' | 'changed'> {
  const agent = new Agent(session);
  const own = await readOwnBar(session, agent);
  if (own.revision !== revision) return 'changed';

  const title = input.menuTitle?.trim() ?? '';
  const lines = input.menuStyle === 'bespoke' ? '' : (input.menuLines ?? '');
  let currentMenu = own.venue?.currentMenu;
  if (!own.menu || own.menu.title !== title || !sameLines(own.menu.lines, lines)) {
    const record = buildMenuRecord(session.did, { venueName: input.name, title, lines, country: input.address?.country }, now);
    // The whole venue is checked before anything is written, so a refusal leaves no stray menu.
    buildVenueRecord(input, undefined, own.venue, now);
    const written = record && (await agent.com.atproto.repo.createRecord({ repo: session.did, collection: MENU_COLLECTION, record })).data;
    currentMenu = written ? { name: title || `${input.name.trim()} Menu`, uri: written.uri, cid: written.cid } : undefined;
  }

  const current = await readRecordForUpdate(agent, session.did, VENUE_COLLECTION, VENUE_RKEY);
  if ((current?.cid ?? null) !== revision) return 'changed';
  const record = buildVenueRecord(input, currentMenu, own.venue, now);
  await agent.com.atproto.repo.putRecord({
    repo: session.did,
    collection: VENUE_COLLECTION,
    rkey: VENUE_RKEY,
    swapRecord: revision,
    record: preserveRecordFields(current?.value, record, Object.keys(VenueRecordSchema.shape)),
  });
  return 'published';
}
