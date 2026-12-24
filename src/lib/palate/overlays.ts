import { DRINK_TYPES, drinkDatabase, type Drink, type PlacedDrink } from '../drinks/data';
import { compareTerrains, type MapPoint } from './overlap';
import { DISLIKED_AT } from './scoring';
import { avoids } from './taste-reading';
import { drinkHeight, SEA_LEVEL, type Height, type Terrain } from './terrain';

/**
 * Pure domain math for `/`'s home lanes and overlays:
 * - `nextDrinks` (what to try next: a few close to your taste, a few further out)
 * - `intersectGrounds` / `rankForTable` / `widestContrastPair` (Table lens, shared with `/mcp`)
 * - `filterDrinksByType` (Drink-type scope filter)
 */

export { DRINK_TYPES };
export type DrinkType = (typeof DRINK_TYPES)[number];

export interface SampledGround {
  step: number;
  rows: Height[][];
}

export interface TableMember {
  id: string;
  label: string;
  terrain: Terrain;
  aversions: MapPoint['aversions'];
  rated: ReadonlyMap<string, number>;
}

/**
 * Shared high ground for a table of 2–6 people: at every grid cell, the
 * worst-case (minimum) expected rating across the group and maximum
 * uncertainty (`sd`). Draws cleanly as one set of contour lines instead of
 * overlapping spaghetti.
 */
export function intersectGrounds(grounds: readonly SampledGround[]): SampledGround | null {
  if (grounds.length === 0) return null;
  const base = grounds[0];
  if (grounds.length === 1) return base;
  const rows: Height[][] = base.rows.map((row, r) =>
    row.map((cell, c) => {
      let rating = cell.rating;
      let sd = cell.sd;
      for (let k = 1; k < grounds.length; k++) {
        const other = grounds[k].rows[r]?.[c];
        if (!other) continue;
        if (other.rating < rating) rating = other.rating;
        if (other.sd > sd) sd = other.sd;
      }
      return { rating, sd };
    })
  );
  return { step: base.step, rows };
}

/**
 * Minimax group ranking: respects every person's aversions, leaves out
 * anything someone at the table rated low (`<= DISLIKED_AT`), and orders by
 * highest worst-case rating across the group (tie-broken by group mean).
 * Shared by `/`'s Table overlay and `/mcp`'s `recommend_for_group`.
 */
export function rankForTable(people: readonly TableMember[], pool?: readonly Drink[], count?: number): Drink[];
export function rankForTable(people: readonly TableMember[], pool: readonly PlacedDrink[], count?: number): PlacedDrink[];
export function rankForTable(
  people: readonly TableMember[],
  pool: readonly PlacedDrink[] = drinkDatabase,
  count?: number
): PlacedDrink[] {
  if (people.length === 0) return [];
  const eligible = pool.filter((drink) =>
    people.every(
      (p) => !avoids(drink, p.aversions) && !((p.rated.get(drink.name) ?? Infinity) <= DISLIKED_AT)
    )
  );
  const ranked = eligible
    .map((drink) => {
      const heights = people.map((p) => drinkHeight(p.terrain, drink).rating);
      return {
        drink,
        worst: Math.min(...heights),
        mean: heights.reduce((a, b) => a + b, 0) / heights.length,
      };
    })
    .sort((a, b) => b.worst - a.worst || b.mean - a.mean || a.drink.name.localeCompare(b.drink.name))
    .map(({ drink }) => drink);
  return count !== undefined ? ranked.slice(0, count) : ranked;
}

/** The two people at the table whose maps have the fewest top drinks in common. */
export function widestContrastPair(
  people: readonly TableMember[]
): { first: string; second: string; inCommon: number } | null {
  if (people.length < 2) return null;
  let widest: { first: string; second: string; inCommon: number } | null = null;
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const { inCommon } = compareTerrains(
        { terrain: people[i].terrain, aversions: people[i].aversions },
        { terrain: people[j].terrain, aversions: people[j].aversions }
      );
      if (!widest || inCommon < widest.inCommon) {
        widest = {
          first: people[i].label,
          second: people[j].label,
          inCommon,
        };
      }
    }
  }
  return widest;
}

export interface NextDrinks {
  /** Close to your taste: the surest you would like. */
  close: Drink[];
  /** Further out: plausible, and less sure. */
  further: Drink[];
}

/** Two pins nearer than this cover each other on a phone, in map points. */
const APART = 1.5;
/** How far a further drink is from every other on the list, so the list covers more of the map than one spot. */
const FURTHER_APART = 4;

/**
 * What to try next: drinks you have not rated, a few close to your taste
 * (`rating - 0.5 · sd`, the surest first), then a few worth a shot further out
 * (`rating + sd`, at or above `SEA_LEVEL`). None sits on another, so each has a
 * pin of its own. When too few are far enough out, more close ones fill the
 * list; when a type has too few untried, the ones you have rated well do.
 */
export function nextDrinks(
  pool: readonly Drink[],
  terrain: Terrain,
  aversions: MapPoint['aversions'],
  rated: ReadonlyMap<string, number>,
  limits: { close: number; further: number } = { close: 3, further: 3 }
): NextDrinks {
  const eligible = pool
    .filter((d) => !avoids(d, aversions) && !((rated.get(d.name) ?? Infinity) <= DISLIKED_AT))
    .map((drink) => ({ drink, ...drinkHeight(terrain, drink) }));
  const surest = [...eligible].sort((a, b) => b.rating - 0.5 * b.sd - (a.rating - 0.5 * a.sd));
  const upside = eligible.filter((s) => s.rating >= SEA_LEVEL).sort((a, b) => b.rating + b.sd - (a.rating + a.sd));

  const close: Drink[] = [];
  const further: Drink[] = [];
  const add = (to: Drink[], from: readonly { drink: Drink }[], upTo: number, apart: number, triedToo = false) => {
    for (const { drink } of from) {
      if (to.length >= upTo) return;
      const listed = [...close, ...further];
      if (listed.includes(drink) || (!triedToo && rated.has(drink.name))) continue;
      if (listed.every((d) => Math.hypot(d.x - drink.x, d.y - drink.y) >= apart)) to.push(drink);
    }
  };
  add(close, surest, limits.close, APART);
  add(further, upside, limits.further, FURTHER_APART);
  const fill = limits.close + limits.further - further.length;
  add(close, surest, fill, APART);
  add(close, surest, fill, 0);
  add(close, surest, fill, 0, true);
  return { close, further };
}

/** Narrow a drink pool by `Drink['type']` (or return the full pool when `null`). */
export function filterDrinksByType<T extends Pick<Drink, 'type'>>(
  pool: readonly T[],
  type: DrinkType | null
): T[] {
  return type ? pool.filter((d) => d.type === type) : [...pool];
}
