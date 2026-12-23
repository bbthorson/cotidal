import { drinkDatabase, type Drink } from '../drinks/data';
import { quadrantIdFor, type QuadrantId } from '../map/coordinates';
import { wayTo } from '../drinks/search';
import { compareTerrains, REACH_FOR, TOP, type TerrainOverlap } from './overlap';
import { avoids, evidenceFor, nearestHilltop, type Aversions, type NamedRating } from './taste-reading';
import { drinkHeight, peaks, rankByTerrain, settledObservations, type Terrain } from './terrain';

/**
 * One comparison, whatever is compared with a taste: a drink is a point on
 * the map, a person is a set of points — their ground — and a region is a
 * quarter of it. Whichever it is, the same
 * three things are said (docs/map-first.md, Comparing):
 *
 * - **where it lies** from the nearest of the taste's hilltops (`wayTo`): for
 *   a drink, the drink; for a person, the highest of their hills; for a
 *   region, its nearest edge, or nowhere to go with a hill inside it;
 * - **whether it is reached for**: a drink standing at `REACH_FOR` or higher
 *   on the ground (and not a flavour the taste avoids), or, for a person, how
 *   many of their top `TOP` drinks are the taste's too; for a region, how
 *   many of the taste's own top `TOP` are in it;
 * - **what is behind that**: the taste's own ratings — near the drink, or of
 *   the person's top drinks, or in the region.
 *
 * A person adds where the two part (`compareTerrains`). Never a predicted
 * score: a height decides "reached for", and is never shown.
 */

/** A taste to compare from: someone's ground, what they avoid, and their point (where the ground is flat). */
export interface Side {
  terrain: Terrain;
  aversions: Aversions;
  point: { x: number; y: number };
}

export type Target = { kind: 'drink'; drink: Drink } | { kind: 'person'; side: Side } | { kind: 'region'; id: QuadrantId };

export interface Comparison {
  kind: Target['kind'];
  /** Where the target is measured: the drink, the highest of their hills, or the region where it is nearest. */
  at: { x: number; y: number };
  /** The nearest of the taste's hilltops to it. */
  from: { x: number; y: number };
  distance: number;
  /** Which way, in the axes' words (`chart.wayOf`). */
  words: string;
  /** A drink: high enough on the ground to reach for. A person: any of their top drinks in common. A region: one of the hills is in it. */
  reach: boolean;
  /** A person: how many of their top `TOP` are the taste's top too. A region: how many of the taste's top `TOP` are in it. */
  inCommon?: number;
  /** The taste's own ratings behind it: near the drink, of the person's top drinks, or in the region, highest first. */
  behind: NamedRating[];
  /** A drink: the taste's own latest rating of it, if any. */
  rated?: number;
  /** A person: where the two part, and one for both (`compareTerrains`). */
  overlap?: TerrainOverlap;
}

/** The highest of someone's hills, or their point where the ground is flat. */
export function highestHill(side: Side): { x: number; y: number } {
  const [top] = [...peaks(side.terrain)].sort((a, b) => b.rating - a.rating);
  return top ? { x: top.x, y: top.y } : side.point;
}

/** The place in a region nearest to a point: the point itself when it is in it. */
function nearestIn(id: QuadrantId, p: { x: number; y: number }): { x: number; y: number } {
  const rich = id === 'deep' || id === 'eddy';
  const savory = id === 'deep' || id === 'salt-line';
  return { x: p.x < 0 === rich ? p.x : 0, y: p.y < 0 === savory ? p.y : 0 };
}

const topOf = (side: Side, drinks: readonly Drink[]) =>
  rankByTerrain(side.terrain, drinks.filter((d) => !avoids(d, side.aversions)))
    .slice(0, TOP)
    .map((r) => r.drink);

const highestFirst = (ratings: NamedRating[]) => ratings.sort((a, b) => b.hedonic - a.hedonic || a.name.localeCompare(b.name)).slice(0, 3);

/** A region against a taste: which of its hills is nearest, and what of its own is there. */
function compareRegion(base: Side, id: QuadrantId, drinks: readonly Drink[]): Comparison {
  const hills = peaks(base.terrain);
  const [nearest] = (hills.length > 0 ? hills : [base.point])
    .map((hill) => ({ from: { x: hill.x, y: hill.y }, at: nearestIn(id, hill) }))
    .sort((a, b) => Math.hypot(a.at.x - a.from.x, a.at.y - a.from.y) - Math.hypot(b.at.x - b.from.x, b.at.y - b.from.y));
  const here = drinks.filter((d) => quadrantIdFor(d.x, d.y) === id);
  const ratings = settledObservations(base.terrain);
  return {
    kind: 'region',
    ...nearest,
    ...wayTo(nearest.from, nearest.at),
    reach: quadrantIdFor(nearest.from.x, nearest.from.y) === id,
    inCommon: topOf(base, drinks).filter((d) => quadrantIdFor(d.x, d.y) === id).length,
    behind: highestFirst(here.flatMap((d) => {
      const own = ratings.get(d.name);
      return own ? [{ name: d.name, hedonic: own.hedonic, source: own.source }] : [];
    })),
  };
}

export function compareWith(base: Side, target: Target, drinks: readonly Drink[] = drinkDatabase): Comparison {
  if (target.kind === 'region') return compareRegion(base, target.id, drinks);
  const at = target.kind === 'drink' ? { x: target.drink.x, y: target.drink.y } : highestHill(target.side);
  const from = nearestHilltop(base.terrain, at, base.point);
  const { distance, words } = wayTo(from, at);
  const ratings = settledObservations(base.terrain);

  if (target.kind === 'drink') {
    const d = target.drink;
    return {
      kind: 'drink',
      at,
      from,
      distance,
      words,
      reach: !avoids(d, base.aversions) && drinkHeight(base.terrain, d).rating >= REACH_FOR,
      behind: evidenceFor(base.terrain, d),
      rated: ratings.get(d.name)?.hedonic,
    };
  }

  const overlap = compareTerrains(
    { terrain: base.terrain, aversions: base.aversions },
    { terrain: target.side.terrain, aversions: target.side.aversions },
    drinks
  );
  const behind = highestFirst(
    topOf(target.side, drinks).flatMap((d) => {
      const own = ratings.get(d.name);
      return own ? [{ name: d.name, hedonic: own.hedonic, source: own.source }] : [];
    })
  );
  return { kind: 'person', at, from, distance, words, reach: overlap.inCommon > 0, inCommon: overlap.inCommon, behind, overlap };
}
