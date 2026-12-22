import { DRINK_TYPES, drinkDatabase, type Drink, type PlacedDrink } from '../drinks/data';
import { compareTerrains, type MapPoint } from './overlap';
import { DISLIKED_AT } from './scoring';
import { avoids } from './taste-reading';
import { drinkHeight, SEA_LEVEL, type Height, type Terrain } from './terrain';

/**
 * Pure domain math for `/`'s home lanes and overlays:
 * - `splitHomeLanes` (Wheelhouse vs. Worth a shot, using GP `rating` and `sd`)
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

export interface HomeLanes {
  /** Safe bets: proven favorites and high-confidence matches (`rating - 0.5 · sd`). */
  wheelhouse: Drink[];
  /** Untried drinks with high uncertainty (`sd`) and plausible upside (`rating >= 5`), ranked by `rating + 1.0 · sd`. */
  worthAShot: Drink[];
}

const WHEELHOUSE_SD_WEIGHT = 0.5;
const WORTH_A_SHOT_SD_WEIGHT = 1.0;

/**
 * Splits a drink pool into two ordering lanes using the GP terrain's expected
 * `rating` and uncertainty `sd`:
 * - **Wheelhouse**: conservative safe bets (`rating - 0.5 · sd`), combining
 *   proven favorites and high-confidence untried drinks.
 * - **Worth a shot**: untried drinks outside Wheelhouse with `rating >= 5` and
 *   no aversions, ordered by uncertainty-weighted upside (`rating + 1.0 · sd`)
 *   so trying one sharpens your map.
 */
export function splitHomeLanes(
  pool: readonly Drink[],
  terrain: Terrain,
  aversions: MapPoint['aversions'],
  rated: ReadonlyMap<string, number>,
  limits: { wheelhouse?: number; worthAShot?: number } = {}
): HomeLanes {
  const wheelhouseLimit = limits.wheelhouse ?? 6;
  const worthAShotLimit = limits.worthAShot ?? 5;

  const eligible = pool
    .filter((d) => !avoids(d, aversions) && !((rated.get(d.name) ?? Infinity) <= DISLIKED_AT))
    .map((drink, order) => {
      const { rating, sd } = drinkHeight(terrain, drink);
      return { drink, rating, sd, order };
    });

  const wheelhouse = [...eligible]
    .sort(
      (a, b) =>
        b.rating - WHEELHOUSE_SD_WEIGHT * b.sd - (a.rating - WHEELHOUSE_SD_WEIGHT * a.sd) ||
        a.order - b.order
    )
    .slice(0, wheelhouseLimit)
    .map((s) => s.drink);

  const inWheelhouse = new Set(wheelhouse.map((d) => d.name));

  const worthAShot = eligible
    .filter((s) => !rated.has(s.drink.name) && !inWheelhouse.has(s.drink.name) && s.rating >= SEA_LEVEL)
    .sort(
      (a, b) =>
        b.rating + WORTH_A_SHOT_SD_WEIGHT * b.sd - (a.rating + WORTH_A_SHOT_SD_WEIGHT * a.sd) ||
        b.sd - a.sd ||
        a.order - b.order
    )
    .slice(0, worthAShotLimit)
    .map((s) => s.drink);

  return { wheelhouse, worthAShot };
}

/** Narrow a drink pool by `Drink['type']` (or return the full pool when `null`). */
export function filterDrinksByType<T extends Pick<Drink, 'type'>>(
  pool: readonly T[],
  type: DrinkType | null
): T[] {
  return type ? pool.filter((d) => d.type === type) : [...pool];
}
