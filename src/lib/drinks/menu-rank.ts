import { showPrice, type MenuPrice } from '@/lib/drinks/menu-price';
import { drinkDatabase, type Drink, type PlacedDrink, type User } from '@/lib/drinks/data';
import { placeHouse, sameLine } from '@/lib/drinks/house-drink';
import { baseName, matchDrink, normalizeName } from '@/lib/drinks/search';
import { nameKey } from '@/lib/drinks/producers';
import {
  extractMenuPrice,
  menuCautions,
  isNonAlcoholic,
  parseSectionHeader,
  placeDirectional,
  splitMenuLine,
  suggestClosestDrink,
  type DirectionalPlacement,
} from '@/lib/drinks/ingredient-match';
import { byRelevance, DISLIKED_AT, relevanceOf, settledLog, type MinimalDrinkLog, type Relevance } from '@/lib/palate/scoring';
import { ratedDrinkName, sourceOf, type RatedRecord } from '@/lib/palate/ratings';
import { buildTerrain, type Terrain, type TerrainStart } from '@/lib/palate/terrain';
import { titleOf, type Register } from '@/lib/drinks/register';
import type { Aversions } from '@/lib/palate/taste-reading';

/**
 * A menu someone typed or pasted, and the order to have it in. Used by
 * Compass's bar view (a bar's menu, or a menu with no bar); the ranking is
 * the one Compass's own list uses (`relevanceOf`), plus the
 * bar when it is named.
 */

export interface MenuItem {
  /** As typed, or the register's title when it was picked from the map. */
  label: string;
  /** As printed or pasted, before alias/price normalization. */
  source?: string;
  /** Optional ingredient description parsed from a pasted menu line. */
  description?: string;
  /** Optional menu section header (`Les Martinis`, `Non-Alcoholic`, etc.). */
  section?: string;
  /** Optional menu price (`$18`) when present on the source line. */
  price?: string;
  /** True when the line or its section indicates a non-alcoholic / zero-proof drink. */
  nonAlcoholic?: boolean;
  drink: Drink | null;
  /** The name it was printed under (White Claw, Lambrusco di Sorbara), when that is not `drink`'s own. */
  printed?: string;
  /** Directional placement from listed ingredients when `drink` is null. */
  directional?: DirectionalPlacement | null;
  /** Closest structural classic when `drink` is null and ingredients give a clear signal. */
  relative?: Drink | null;
  /** When `drink` is null, where this bar's own drink is estimated to sit (`placeHouse`); null with nothing to go on. */
  house?: PlacedDrink | null;
}

/** The drink on the map a menu line names: by name or alias (`matchDrink`), or by register title. */
export function placeDrink(label: string, register: Register): Drink | null {
  const want = baseName(label);
  if (!want) return null;
  return matchDrink(label) ?? drinkDatabase.find((d) => baseName(register[d.name]?.title ?? '') === want) ?? null;
}

/** What a menu calls a drink, when it is neither its name nor its title: an alias as we spell it. */
function printedAs(name: string, drink: Drink | null, title: string): string | undefined {
  const said = baseName(name);
  if (!drink || said === baseName(drink.name) || said === baseName(title)) return undefined;
  return drink.aliases?.find((alias) => normalizeName(alias) === normalizeName(name)) ?? name;
}

/** The list with one more line on it: a repeat of a line already there changes nothing. The same kind of drink under another name (another maker's, another Lambrusco) is a line of its own. */
export function addMenuLine(
  items: MenuItem[],
  entry: string,
  register: Register,
  section?: string
): MenuItem[] {
  const price = extractMenuPrice(entry);
  const { name, description } = splitMenuLine(entry);
  if (!name) return items;
  const text = description ? `${name} ${description}` : name;
  const nonAlcoholic = isNonAlcoholic(text, section);
  const drink = nonAlcoholic ? null : placeDrink(name, register);
  const shown = drink ? titleOf(register, drink.name) : name;
  const printed = printedAs(name, drink, shown);
  if (items.some((i) => sameLine(i, { label: shown, printed, nonAlcoholic }))) return items;
  const directional = !drink && description ? placeDirectional(text, undefined, { section, name }) : null;
  const relative =
    !drink && !nonAlcoholic
      ? (directional?.closestClassic ?? suggestClosestDrink(text, undefined, { section, nonAlcoholic, name }))
      : null;
  const item: MenuItem = {
    label: shown,
    source: entry.trim(),
    ...(description ? { description } : {}),
    ...(section ? { section } : {}),
    ...(price ? { price } : {}),
    ...(nonAlcoholic ? { nonAlcoholic: true } : {}),
    drink,
    ...(printed ? { printed } : {}),
    ...(directional ? { directional } : {}),
    ...(relative ? { relative } : {}),
  };
  return [...items, drink ? item : { ...item, house: placeHouse(item) }];
}

/** Add a multi-line pasted menu block, one drink per line (tracking section headers). */
export function addMenuLines(items: MenuItem[], block: string, register: Register): MenuItem[] {
  let next = items;
  let currentSection: string | undefined;
  for (const raw of block.split(/\r?\n/)) {
    const header = parseSectionHeader(raw);
    if (header) {
      currentSection = header;
      continue;
    }
    next = addMenuLine(next, raw, register, currentSection);
  }
  return next;
}

/** A price as a pasted line carries it, `" $14"`; nothing for one `extractMenuPrice` could not take off again. */
function pricedAs(price: MenuPrice | null | undefined): string {
  const shown = price ? showPrice(price) : null;
  return shown && extractMenuPrice(shown) === shown ? ` ${shown}` : '';
}

/** Keep the section names and prices when a bar's published menu opens in the app or the assistant. */
export function publishedMenuLines(sections: readonly {
  name?: string | null;
  items: readonly { name: string; description: string | null; price?: MenuPrice | null }[];
}[]): string[] {
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  return sections.flatMap((section) => [
    `## ${flat(section.name ?? '') || 'Menu'}`,
    ...section.items.map(({ name, description, price }) => (description ? `${flat(name)} — ${flat(description)}` : flat(name)) + pricedAs(price)),
  ]);
}

/** Keep section boundaries across a quiz or return visit. */
export function capturedMenuLines(items: readonly MenuItem[]): string[] {
  let section: string | undefined;
  return items.flatMap((item) => {
    const line = item.source ?? (item.description ? `${item.label} — ${item.description}` : item.label);
    if (item.section === section) return [line];
    section = item.section;
    return [`## ${section ?? 'Menu'}`, line];
  });
}

export type ScoredDrink = Drink & Relevance;

/** Your menu: the top pick and seven more. */
export const MENU_LENGTH = 8;

export type { TerrainStart } from '@/lib/palate/terrain';

/** With no quiz to read, your point stands in for where the questions put you. */
const startFrom = (you: { x: number; y: number; variance?: { x: number; y: number } }): TerrainStart => ({
  x: you.x,
  y: you.y,
  ...(you.variance ? { variance: you.variance } : {}),
});

/**
 * Every drink still on offer to you, highest on your terrain first
 * (`relevanceOf`): your aversions taken off, and a drink you rated 3 or
 * lower last time taken off with them. The one ranking, so Compass's list
 * and the chart it fills in cannot disagree. No venue here: the venue term is
 * for a bar's menu (`rankMenu`), which knows the bar.
 *
 * `start` is where the questions put you (`quizStart`); without it, your
 * point stands in for it.
 */
export function scoreDrinks(
  user: User & { variance?: { x: number; y: number } },
  vibeTags: Record<string, number> | undefined,
  ratings: readonly TasteRecord[],
  start: TerrainStart = startFrom(user),
  drinks: Drink[] = drinkDatabase
): ScoredDrink[] {
  const dislikesSmoke = user.filters.includes('noSmoke');
  const dislikesBitter = user.filters.includes('noBitter');
  const dislikesAnise = user.filters.includes('noAnise');

  const logs = ratingLogs(ratings);
  const terrain = buildTerrain(start, ratings, drinks);

  return drinks
    .filter((d) => !(dislikesSmoke && d.hasSmoke) && !(dislikesBitter && d.isBitter) && !(dislikesAnise && d.hasAnise))
    .filter((drink) => {
      const latest = settledLog(logs, drink.name);
      return !(latest && latest.hedonicScale <= DISLIKED_AT);
    })
    .map((drink) => ({
      ...drink,
      ...relevanceOf(
        { x: user.x, y: user.y, vibeTags: vibeTags || null, tolerances: user.tolerances ?? null },
        drink,
        logs,
        null,
        terrain
      ),
    }))
    .sort(byRelevance);
}

/** What a menu is ranked by: a rating, and where it was poured when it says. A memory has no place. */
export interface TasteRecord extends RatedRecord {
  isHomePour?: boolean;
  venue?: { entity: { name: string } };
}

/** Ratings as the scorer reads them: what was rated, how it came to be, where, and when. */
export function ratingLogs(ratings: readonly TasteRecord[]): MinimalDrinkLog[] {
  return ratings.map((r) => ({
    // The catalog's name for the drink, by slug then name: the scorer compares
    // names, and a pour saved as typed ("margarita") is the Margarita.
    drinkName: ratedDrinkName(r),
    location: r.isHomePour ? 'Home Pour' : r.venue?.entity.name,
    hedonicScale: r.rating.hedonic,
    source: sourceOf(r),
    createdAt: r.createdAt,
  }));
}

/** A menu's line with a place on the map. */
export interface PlacedLine {
  /** From the library, or this bar's own with an `estimate`. */
  drink: PlacedDrink;
  item: MenuItem;
  /** What it has that you avoid; empty with no taste to say. */
  cautions: (keyof Aversions)[];
}

/** Which line it is: its drink, and the name it is printed under when that is another (`nameKey`). */
export const lineKey = ({ drink, item }: Pick<PlacedLine, 'drink' | 'item'>): string => nameKey(item.printed, drink.name);

/** The drinks on a menu, in its order, each once: two brands of a kind, or two names for it, are one drink on the map. */
export const drinksOnMenu = (lines: readonly PlacedLine[]): string[] => [...new Set(lines.map((line) => line.drink.name))];

export interface RankedDrink extends PlacedLine, Relevance {}

/** The lines with a place, in the menu's own order: what a reader with no taste yet is shown. */
export const placedLines = (items: readonly MenuItem[]): PlacedLine[] =>
  items.flatMap((item) => {
    const drink = item.drink ?? item.house;
    return drink ? [{ item, drink, cautions: [] }] : [];
  });

type MenuTaste = Parameters<typeof relevanceOf>[0] & {
  variance?: { x: number; y: number };
  dislikesSmoke?: boolean;
  dislikesAnise?: boolean;
  dislikesBitter?: boolean;
};

/**
 * A menu's drinks in order, the same in the browser and the public tools:
 * every line with a place, the bar's own drinks by their estimates
 * (`placeHouse`), which `drinkHeight` holds to less. What you avoid comes
 * last, and a zero-proof drink after the rest: on a list of what to have, it
 * is asked for, not assumed. A line with no place gets no rank.
 */
export function rankPlacedMenu(
  items: readonly MenuItem[],
  you: MenuTaste,
  logs: MinimalDrinkLog[],
  where: string | null,
  terrain: Terrain,
  aversions: Aversions,
): RankedDrink[] {
  return placedLines(items).map(({ item, drink }) => (
    { item, drink, cautions: menuCautions(item, aversions), ...relevanceOf(you, drink, logs, where, terrain) }
  )).sort((a, b) =>
    Number(!!a.cautions.length) - Number(!!b.cautions.length)
    || Number(!!a.item.nonAlcoholic) - Number(!!b.item.nonAlcoholic)
    || byRelevance(a, b));
}

/** The website can use local details (including the venue of a past pour) when available. */
export function rankMenu(
  items: MenuItem[],
  you: MenuTaste,
  ratings: readonly TasteRecord[],
  where: string | null,
  start: TerrainStart = startFrom(you),
): RankedDrink[] {
  return rankPlacedMenu(items, you, ratingLogs(ratings), where, buildTerrain(start, ratings), {
    smoke: you.dislikesSmoke ?? false, bitter: you.dislikesBitter ?? false, anise: you.dislikesAnise ?? false,
  });
}
