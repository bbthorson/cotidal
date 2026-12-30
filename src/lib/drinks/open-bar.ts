import { SAMPLE_BAR_DID } from '../atproto/sample-bar';
import type { DrinkPick, OpenBar } from '../device-store';
import type { Register } from './register';
import { drinksRead, readingLine, withReadings, type MenuReadings } from './house-drink';
import { addMenuLines, capturedMenuLines, type MenuItem } from './menu-rank';
import type { BarAccount, PourDraft, RateRequest } from '../pours/pour-draft';

/** An open bar stays active on the device for a few hours unless explicitly left. */
export const OPEN_BAR_TTL_HOURS = 4;
const HOUR_MS = 60 * 60 * 1000;

/** True when a persisted open bar is still within the active session window. */
export function isOpenBarFresh(openedAt: string | undefined, now = Date.now()): boolean {
  if (!openedAt) return false;
  const then = Date.parse(openedAt);
  if (!Number.isFinite(then)) return false;
  const elapsed = now - then;
  return elapsed >= 0 && elapsed < OPEN_BAR_TTL_HOURS * HOUR_MS;
}

export interface RisenDrink {
  name: string;
  /** New 1-based rank on the bar's menu. */
  rank: number;
  /** How many places it climbed. */
  climbed: number;
}

/**
 * Which drink rose on a bar's ranked menu after a pour. Picks the highest-ranked
 * drink (excluding the one just rated) whose position improved; returns null if
 * no other drink moved up.
 */
export function risenDrink(
  before: readonly string[],
  after: readonly string[],
  ratedDrink: string
): RisenDrink | null {
  const rated = ratedDrink.toLowerCase();
  const prevIndex = new Map<string, number>();
  before.forEach((name, i) => prevIndex.set(name.toLowerCase(), i));

  let best: RisenDrink | null = null;
  for (let i = 0; i < after.length; i++) {
    const name = after[i];
    if (name.toLowerCase() === rated) continue;
    const prev = prevIndex.get(name.toLowerCase());
    if (prev !== undefined && i < prev) {
      const climbed = prev - i;
      if (!best || i + 1 < best.rank) {
        best = { name, rank: i + 1, climbed };
      }
    }
  }
  return best;
}

/** A bar open on the map. No name means no bar named: a menu in hand, at home. `at` is where the bar is. */
export interface Venue {
  name: string | null;
  at?: { lat: number; lon: number };
  /** OpenStreetMap element id (`node/123` or `way/456`) when opened from nearby bars. */
  osmId?: string;
  /** Preloaded menu lines (from `/v/<handle>`). */
  initialLines?: string[];
  /** What those lines were read as, when they were kept with them. */
  initialReadings?: MenuReadings;
  /** The bar's account, when opened from its page (`/v/<handle>`). */
  account?: BarAccount;
  /** The lines the bar put up itself, when it did: they are read, not edited. */
  published?: string[];
}

/** The made-up bar (`sample-bar.ts`): its menu is there to try, and nobody is having anything at it. */
export const isSampleBar = ({ account }: Pick<Venue, 'account'>): boolean => account?.did === SAMPLE_BAR_DID;

/** Whether a line is the bar's own, not one a reader added to it. */
export const isBarsLine = (venue: Venue, item: MenuItem): boolean => !!item.source && !!venue.published?.includes(item.source);

/** The menu a list of typed or saved lines makes, each line matched to a drink (`addMenuLines`). */
export function menuItemsFrom(lines: readonly string[], register: Register): MenuItem[] {
  return lines.length > 0 ? addMenuLines([], lines.join('\n'), register) : [];
}

/** A saved bar's menu, with its lines placed as they were read. */
export const savedMenu = (saved: OpenBar, register: Register): MenuItem[] =>
  withReadings(menuItemsFrom(saved.lines, register), (item) => drinksRead(item, saved.readings ?? {}));

/** The bar's name as a pour would carry it: the venue's own, or the one typed for a menu in hand; null with none. */
export function barNameOf(venue: Venue | null, typedBar: string): string | null {
  return venue ? (venue.name ?? typedBar).trim() || null : null;
}

/** How many drinks a saved menu has: its lines but the section headings (`capturedMenuLines`). */
export const drinksOn = (saved: OpenBar): number => saved.lines.filter((line) => !line.startsWith('## ')).length;

/** Bar names compare by their words, not their case or spacing. */
const foldBar = (name: string | null | undefined) => (name ?? '').trim().toLowerCase();

/** Which bar is open, for the browser's history (`OpenView.bar`): empty for a menu that names none. */
export const barKeyOf = foldBar;

/**
 * Where a bar's menu is, for a pour logged there: the bar open now (`'open'`),
 * the one saved on the device a few hours ago (`'saved'`), or neither.
 */
export function barMenuSource(
  target: string,
  open: { venue: Venue | null; barName: string | null },
  saved: OpenBar | null,
  now = Date.now()
): 'open' | 'saved' | null {
  const folded = foldBar(target);
  if (!folded) return null;
  if (open.venue && foldBar(open.barName) === folded) return 'open';
  if (saved && isOpenBarFresh(saved.openedAt, now) && foldBar(saved.name) === folded) return 'saved';
  return null;
}

/** A saved bar opened again: where it is and whose it is, and its menu's lines when asked for. */
export function venueFromSaved(saved: OpenBar, withLines = false): Venue {
  return {
    name: saved.name,
    ...(saved.at ? { at: saved.at } : {}),
    ...(saved.osmId ? { osmId: saved.osmId } : {}),
    ...(saved.account ? { account: saved.account } : {}),
    ...(saved.published ? { published: saved.published } : {}),
    ...(withLines && saved.lines.length > 0 ? { initialLines: saved.lines, ...(saved.readings ? { initialReadings: saved.readings } : {}) } : {}),
  };
}

/** What to keep on the device for the open bar, or null when there is nothing to keep (no name, no menu). */
export function openBarRecord(venue: Venue, barName: string | null, items: readonly MenuItem[], readings: MenuReadings = {}, now = new Date()): OpenBar | null {
  const lines = capturedMenuLines(items);
  if (!barName && lines.length === 0) return null;
  // Only what this menu's lines were read as: the readings outlive a line taken off.
  const kept = Object.fromEntries(items.map(readingLine).filter((line) => Object.hasOwn(readings, line)).map((line) => [line, readings[line]]));
  return {
    name: barName,
    ...(venue.at ? { at: venue.at } : {}),
    ...(venue.osmId ? { osmId: venue.osmId } : {}),
    ...(venue.account ? { account: venue.account } : {}),
    ...(venue.published ? { published: venue.published } : {}),
    lines,
    ...(Object.keys(kept).length > 0 ? { readings: kept } : {}),
    openedAt: now.toISOString(),
  };
}

/**
 * The bar a pour or a pick is at: its name, and where it is and whose it is
 * only when the name is the venue's own (a name typed for a menu in hand
 * names no place and no account). With a venue but no name, at home.
 */
function barOf(venue: Venue | null, barName: string | null): Pick<PourDraft, 'bar' | 'atHome' | 'at' | 'account'> {
  if (!barName) return venue ? { atHome: true } : {};
  const own = barName === venue?.name;
  return {
    bar: barName,
    ...(own && venue?.at ? { at: venue.at } : {}),
    ...(own && venue?.account ? { account: venue.account } : {}),
  };
}

/** A drink kept to be rated later, at the bar that is open or with none. */
export function pickFor(drink: string, venue: Venue | null, barName: string | null, now = new Date()): DrinkPick {
  return { drink, ...barOf(venue, barName), pickedAt: now.toISOString() };
}

/** Whether a pick was made on this menu: at the bar of that name, or on a menu in hand that names none. */
export const pickedAt = (pick: DrinkPick | null, barName: string | null): boolean => !!pick && foldBar(pick.bar) === foldBar(barName);

/** What Rate this opens: the drink, and at a named bar a draft that carries the bar. */
export function rateRequestFor(drink: string, venue: Venue | null, barName: string | null): RateRequest {
  if (!barName) return { drink };
  const { atHome: _home, ...bar } = barOf(venue, barName);
  return { drink, draft: { drink, ...bar } };
}
