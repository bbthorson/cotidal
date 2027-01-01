import { compass, explore, known, quadrants } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { PoursScreen } from '@/lib/map/map-url';
import type { RateRequest } from '@/lib/pours/pour-draft';

export interface MapVenueSummary {
  name: string | null;
}

export type CardMode<V extends MapVenueSummary = MapVenueSummary> =
  | { kind: 'rate'; key: 'rate' | 'moved'; request: RateRequest }
  | { kind: 'drink'; key: string; drink: Drink }
  | { kind: 'venue'; key: string; venue: V }
  | { kind: 'region'; key: string; regionId: QuadrantId }
  | { kind: 'known'; key: 'known' }
  | { kind: 'pours'; key: 'pours' }
  | { kind: 'reset'; key: 'reset' }
  | { kind: 'waiting'; key: 'home' }
  | { kind: 'cold'; key: 'home' }
  | { kind: 'home'; key: 'home' };

/** What is open on `/`, all at once: which of it the card shows is `resolveCardMode`'s to say. */
export interface Showing<V extends MapVenueSummary = MapVenueSummary> {
  rateRequest: RateRequest | null;
  hasLastPour: boolean;
  moved: boolean;
  selectedDrink: Drink | null;
  venue: V | null;
  region: QuadrantId | null;
  knownOpen: boolean;
  poursOpen: PoursScreen | null;
  waiting: boolean;
  cold: boolean;
  hasRated: boolean;
}

/**
 * Resolves which screen the map's card shows, in strict priority order:
 * rating / moved reveal -> drink -> pours -> bar -> region -> waiting -> drinks you know -> cold -> home.
 * `waiting` is a coordinate still being read, or that of whoever is on the map with you: neither asked for nor shown as missing.
 */
export function resolveCardMode<V extends MapVenueSummary>(input: Showing<V>): CardMode<V> {
  if (input.hasLastPour || input.rateRequest) {
    return { kind: 'rate', key: input.moved ? 'moved' : 'rate', request: input.rateRequest ?? {} };
  }
  if (input.selectedDrink) return { kind: 'drink', key: `drink:${input.selectedDrink.name}`, drink: input.selectedDrink };
  if (input.poursOpen === 'reset') return { kind: 'reset', key: 'reset' };
  // With no coordinate and nothing rated there is no log to show: the cold state asks instead.
  if (input.poursOpen && (!input.cold || input.hasRated)) return { kind: 'pours', key: 'pours' };
  if (input.venue) return { kind: 'venue', key: `bar:${input.venue.name ?? ''}`, venue: input.venue };
  if (input.region) return { kind: 'region', key: `region:${input.region}`, regionId: input.region };
  if (input.waiting) return { kind: 'waiting', key: 'home' };
  if (input.knownOpen && !input.cold) return { kind: 'known', key: 'known' };
  if (input.cold) return { kind: 'cold', key: 'home' };
  return { kind: 'home', key: 'home' };
}

/**
 * A screen by its own title, for the way out of whatever is open over it: a
 * drink opened from a bar's menu goes back to that bar, by name.
 */
function screenName(mode: CardMode, name: (drinkName: string) => string, bar: string | null): string {
  switch (mode.kind) {
    case 'drink':
      return name(mode.drink.name);
    case 'venue':
      return bar ?? compass.atMenu.homeTitle;
    case 'region':
      return quadrants.find((q) => q.id === mode.regionId)?.name ?? explore.backToStart;
    case 'known':
      return known.title;
    case 'pours':
      return explore.yoursTitle;
    default:
      return explore.backToStart;
  }
}

/**
 * The screen the card shows, and those under it: `list` is the one a drink is
 * open over (itself, with no drink open), `back` the name of where its way out
 * goes, and `underPours` what your pours are open over.
 */
export function resolveScreens<V extends MapVenueSummary>(showing: Showing<V>, name: (drinkName: string) => string, bar: string | null) {
  const mode = resolveCardMode(showing);
  const unrated = { ...showing, rateRequest: null, hasLastPour: false, moved: false };
  return {
    mode,
    list: mode.kind === 'drink' ? resolveCardMode({ ...showing, selectedDrink: null }).kind : mode.kind,
    back: screenName(resolveCardMode(mode.kind === 'drink' ? { ...unrated, selectedDrink: null } : unrated), name, bar),
    underPours: screenName(resolveCardMode({ ...showing, poursOpen: null }), name, bar),
  };
}

/** The screens that are a list to find something in, and those of them whose title is the place it is for. */
const LISTS: ReadonlySet<CardMode['kind']> = new Set(['waiting', 'cold', 'home', 'venue', 'region', 'known']);
const PLACES: ReadonlySet<CardMode['kind']> = new Set(['waiting', 'home', 'venue']);

/** The screen's title is a place, tapped to change it (`PlacePicker`). */
export const isPlace = (kind: CardMode['kind']): boolean => PLACES.has(kind);

/**
 * Whether the card comes up over a phone's map as it opens: to rate, for
 * whatever asked for it (`asked`), for a bar opened with no menu, which is a
 * form to fill in over a map with nothing on it, and for drinks to score that
 * a chat or the questions led to, which the map would push out of sight. What
 * a rating moved is on the map, so there it stays down.
 */
export function cardComesUp(input: { kind: CardMode['kind']; moved: boolean; asked: boolean; bareMenu: boolean; ledToKnown: boolean }): boolean {
  if (input.moved) return false;
  return input.asked || input.bareMenu || input.kind === 'rate' || (input.kind === 'known' && input.ledToKnown);
}

/**
 * Whether the two questions are up, their answers over the map, for someone with
 * no coordinate: over a bar's menu with something on it to rank, or over the
 * list of whoever is on the map.
 */
export const asksOver = (input: { kind: CardMode['kind']; asked: boolean; pins: number; company: boolean }): boolean =>
  input.asked && ((input.kind === 'venue' && input.pins > 0) || (input.kind === 'cold' && input.company));

/** A menu longer than this is worth searching; a shorter one is read. */
const LONG_MENU = 12;

export interface FindView {
  /** The title is a place: the search and the filter are buttons beside it, so the list starts right under. Elsewhere the box is out, with the filter beside it. */
  atPlace: boolean;
  /** The buttons beside a place's title, and whether the search is one of them. */
  tools: boolean;
  searchTool: boolean;
  /** The search is out, or has words in it. */
  searching: boolean;
  /** The search box, and the drink types (or the one chosen), under the title. */
  box: boolean;
  types: boolean;
}

/**
 * What there is to find things with. A list has the search; one drink, your
 * pours, rating and a reveal don't. An empty menu has nothing to find, and a
 * short one is read rather than searched. The filter narrows what the map
 * draws, so its row stays wherever the search does.
 */
export function resolveFind(input: {
  kind: CardMode['kind'];
  /** The open bar's menu: its lines, and how many are placed on the map. */
  menu: { lines: number; placed: number } | null;
  searchOpen: boolean;
  query: string;
  typesOpen: boolean;
  typed: boolean;
}): FindView {
  const { kind, menu } = input;
  const atPlace = isPlace(kind);
  const list = LISTS.has(kind);
  const searchTool = !menu || menu.placed > LONG_MENU;
  const searching = input.searchOpen || !!input.query;
  return {
    atPlace,
    tools: atPlace && menu?.lines !== 0,
    searchTool,
    searching,
    box: list && menu?.lines !== 0 && (!atPlace || (searchTool && searching)),
    // An empty menu has nothing to narrow, whatever was chosen before it.
    types: list && menu?.lines !== 0 && (input.typesOpen || input.typed),
  };
}
