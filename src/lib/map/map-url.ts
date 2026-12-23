import { isValidDid, isValidHandle } from '@atproto/syntax';
import type { Drink } from '../drinks/data';
import { POURS_PARAM, POURS_RESET } from '../atproto/paths';
import { drinkOf } from '../drinks/search';
import { areaParam, areaValue, type Area } from './area';
import { QUADRANT_ORDER, type QuadrantId } from './coordinates';

/**
 * The map's address: the path picks the card, the parameters pick what the
 * map draws (docs/map-first.md, The map's address). One vocabulary, read and
 * written here and nowhere else:
 *
 * - `drink=<slug>` — a drink marked on the map, its card open.
 * - `region=<id>` — a region washed on the map, its drinks named, and the
 *   region in the card (`regionPath`): a filter on the drinks, not a page.
 * - `near=<x>,<y>,<distance>` — part of the map, circled, whose drinks the
 *   list is (`area.ts`).
 * - `palate=<handle or DID>` — whose taste the map draws and the card speaks
 *   for: someone else's, read from their public records, read-only. Without
 *   it, yours (your account, or this device).
 * - `with=<handle or DID>` — a second taste over the first, to compare them.
 *   On someone's map a signed-in reader is compared with by default; `with=`
 *   names anyone, so a comparison of two other people is a link too.
 * - `venue=<handle or DID>` — a bar's published menu, drawn as numbered pins
 *   and open in the card (`venueParam`). The server reads it.
 *
 * They combine: `/?palate=alice.bsky.social&drink=negroni` is where a
 * Negroni sits for Alice. Rating links (`?rate=`, `?draft=1&…`,
 * `pour-draft.ts`) carry their own `drink=` for the pour; on those, `drink=`
 * belongs to the pour, not the view.
 *
 * Every value is checked as the rest of the code checks it: a drink through
 * `drinkOf` (by slug, then by name), a person by the protocol's own handle and
 * DID syntax. A value that does not check is dropped, never guessed at.
 */
export const VIEW_PARAMS = {
  drink: 'drink',
  region: 'region',
  near: 'near',
  palate: 'palate',
  with: 'with',
  table: 'table',
  type: 'type',
} as const;

export type DrinkTypeParam = Drink['type'];

const DRINK_TYPE_MAP: Record<string, DrinkTypeParam> = {
  cocktail: 'Cocktail',
  wine: 'Wine',
  beer: 'Beer',
  cider: 'Cider',
  seltzer: 'Seltzer',
  spirit: 'Spirit',
};

export interface MapView {
  /** The drink the view is about, or null. */
  drink: Drink | null;
  /** The region the map is narrowed to, or null. */
  region: QuadrantId | null;
  /** The part of the map the list is about, or null for all of it. */
  near: Area | null;
  /** Whose palate the map draws: a handle (lower case, no `@`) or a DID, or null for yours. */
  palate: string | null;
  /** A second palate to compare with, the same way; null for none named. */
  with: string | null;
  /** Additional companions for a Table overlay (up to 5 valid handles/DIDs). */
  table: string[];
  /** Active drink-type filter, or null. */
  type: DrinkTypeParam | null;
}

/** A handle or a DID as typed into an address: `@Alice.bsky.social` reads as `alice.bsky.social`. */
export function actorParam(value: string | null | undefined): string | null {
  const v = (value ?? '').normalize('NFKC').trim().replace(/^@/, '');
  if (!v) return null;
  if (v.startsWith('did:')) return isValidDid(v) ? v : null;
  const handle = v.toLowerCase();
  return isValidHandle(handle) ? handle : null;
}

/** A region id as typed into an address, or null: only the four the map has. */
export function regionParam(value: string | null | undefined): QuadrantId | null {
  const v = (value ?? '').trim().toLowerCase();
  return (QUADRANT_ORDER as readonly string[]).includes(v) ? (v as QuadrantId) : null;
}

export function drinkTypeParam(value: string | null | undefined): DrinkTypeParam | null {
  const v = (value ?? '').trim().toLowerCase();
  return DRINK_TYPE_MAP[v] ?? null;
}

export function tableParam(value: string | null | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of value.split(',')) {
    const actor = actorParam(part);
    if (actor && !seen.has(actor)) {
      seen.add(actor);
      out.push(actor);
      if (out.length >= 5) break;
    }
  }
  return out;
}

/** A rating link (`?rate=`, `?draft=1&…`): its `drink=` is the pour's, not the view's. */
const isRatingLink = (params: URLSearchParams) => params.has('rate') || params.get('draft') === '1';

/** What an address asks the map to draw. */
export function readMapView(params: URLSearchParams): MapView {
  const rating = isRatingLink(params);
  const drinkValue = rating ? '' : (params.get(VIEW_PARAMS.drink) ?? '').trim();
  return {
    drink: drinkValue ? drinkOf({ slug: drinkValue, name: drinkValue }) : null,
    region: regionParam(params.get(VIEW_PARAMS.region)),
    near: areaParam(params.get(VIEW_PARAMS.near)),
    palate: actorParam(params.get(VIEW_PARAMS.palate)),
    with: actorParam(params.get(VIEW_PARAMS.with)),
    table: tableParam(params.get(VIEW_PARAMS.table)),
    type: drinkTypeParam(params.get(VIEW_PARAMS.type)),
  };
}

/**
 * An address for a view: `path` with the parameters in one order, so the
 * same view is always the same link. A drink is written by its slug, which
 * never changes once a record points at it.
 */
export function viewHref(
  path: string,
  view: {
    drink?: Pick<Drink, 'slug'> | string | null;
    region?: QuadrantId | null;
    near?: Area | null;
    palate?: string | null;
    with?: string | null;
    table?: readonly string[] | null;
    type?: DrinkTypeParam | null;
  }
): string {
  const params = new URLSearchParams();
  const slug = typeof view.drink === 'string' ? view.drink : view.drink?.slug;
  if (slug) params.set(VIEW_PARAMS.drink, slug);
  const region = regionParam(view.region);
  if (region) params.set(VIEW_PARAMS.region, region);
  if (view.near) params.set(VIEW_PARAMS.near, areaValue(view.near));
  const palate = actorParam(view.palate);
  if (palate) params.set(VIEW_PARAMS.palate, palate);
  const other = actorParam(view.with);
  if (other) params.set(VIEW_PARAMS.with, other);
  if (view.table?.length) {
    const clean = tableParam(view.table.join(','));
    if (clean.length) params.set(VIEW_PARAMS.table, clean.join(','));
  }
  const type = drinkTypeParam(view.type);
  if (type) params.set(VIEW_PARAMS.type, type.toLowerCase());
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

const MAX_HANDOFF_ITEMS = 30;
const MAX_HANDOFF_ITEM_LEN = 160;
const MAX_HANDOFF_BAR_LEN = 100;

export interface MenuHandoff {
  bar: string | null;
  items: string[];
}

/**
 * Build a stateless `/` URL that opens `MenuView` pre-populated with a
 * captured bar menu (used by MCP's `rank_menu` so a chat-captured menu opens
 * directly as numbered pins on `/`).
 */
export function menuHandoffHref(
  origin: string,
  items: readonly string[],
  bar?: string | null
): string {
  const url = new URL('/', origin);
  url.searchParams.set('menu', '1');
  const cleanBar = bar?.trim().slice(0, MAX_HANDOFF_BAR_LEN);
  if (cleanBar) url.searchParams.set('bar', cleanBar);
  for (const raw of items) {
    const clean = raw.trim().slice(0, MAX_HANDOFF_ITEM_LEN);
    if (!clean) continue;
    url.searchParams.append('item', clean);
    if (url.searchParams.getAll('item').length >= MAX_HANDOFF_ITEMS) break;
  }
  return url.toString();
}

/** The bar an address opens (`?venue=`), or null. */
export const venueParam = (params: URLSearchParams): string | null => actorParam(params.get('venue'));

/** The address once the bar it opened is put away: without its parameters, or null when it has none. */
export function withoutBar(href: string): string | null {
  const url = new URL(href);
  const before = url.search;
  for (const key of ['venue', 'menu', 'bar', 'item']) url.searchParams.delete(key);
  return url.search === before ? null : url.pathname + url.search + url.hash;
}

/** Your pours in the card: the log, or resetting your taste from its foot. */
export type PoursScreen = 'log' | 'reset';

/** Read `?pours=`. */
export const readPours = (params: URLSearchParams): PoursScreen | null =>
  params.has(POURS_PARAM) ? (params.get(POURS_PARAM) === POURS_RESET ? 'reset' : 'log') : null;

/** The address with your pours open in the card, or put away. */
export function withPours(href: string, open: PoursScreen | null): string {
  const url = new URL(href);
  if (open) url.searchParams.set(POURS_PARAM, open === 'reset' ? POURS_RESET : '1');
  else url.searchParams.delete(POURS_PARAM);
  return url.pathname + url.search + url.hash;
}

/** Read `?menu=1` (and optional `&bar=...&item=...`) from the map's address. */
export function readMenuHandoff(params: URLSearchParams): MenuHandoff | null {
  const items = params
    .getAll('item')
    .map((v) => v.trim().slice(0, MAX_HANDOFF_ITEM_LEN))
    .filter(Boolean)
    .slice(0, MAX_HANDOFF_ITEMS);
  if (params.get('menu') !== '1' && items.length === 0) return null;
  const bar = params.get('bar')?.trim().slice(0, MAX_HANDOFF_BAR_LEN) || null;
  return { bar, items };
}


/**
 * The address after a tap opens or closes a drink or a region on `/`: the
 * current address with `drink=` and `region=` set for the view, your pours put
 * away and every other parameter kept as it was, or null when it should not change. A rating
 * link owns its `drink=` for the pour, so it is left alone.
 */
export function withDrinkAndRegion(href: string, drink: Pick<Drink, 'slug'> | null, region: QuadrantId | null): string | null {
  const url = new URL(href);
  if (isRatingLink(url.searchParams)) return null;
  if (drink?.slug) url.searchParams.set(VIEW_PARAMS.drink, drink.slug);
  else url.searchParams.delete(VIEW_PARAMS.drink);
  const id = regionParam(region);
  if (id) url.searchParams.set(VIEW_PARAMS.region, id);
  else url.searchParams.delete(VIEW_PARAMS.region);
  url.searchParams.delete(POURS_PARAM);
  const path = (u: URL) => u.pathname + u.search + u.hash;
  const next = path(url);
  return next === path(new URL(href)) ? null : next;
}
