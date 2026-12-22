import { drinkDatabase, type Drink } from '../drinks/data';
import { staples } from '../map/drawn';
import { RATING_SD } from './ratings';
import { avoids, type Aversions } from './taste-reading';
import { DRINK_SD, groundBetween, heightAt, KINDS, settledObservations, SIGNAL_SD, type Terrain } from './terrain';

/**
 * Fog: where your map is a guess, because nothing you rated is near. It is
 * the terrain's own uncertainty (`Height.sd`) said as a picture, a share of
 * the map, and the next drinks worth asking about, so all three agree. The
 * questions place a hill but clear nothing: only ratings do.
 */

/** Ground at least this sure is clear, in rating points: what one pour leaves at its own drink. */
export const CLEAR_SD = 1.5;
/** Ground this unsure is all fog: just under what the terrain starts from, so a far-off rating does not thin it everywhere. */
export const FOG_SD = SIGNAL_SD * 0.96;

/** How thick the fog is over ground this unsure, 0 (clear) to 1. */
export const fogOf = (sd: number): number => Math.min(1, Math.max(0, (sd - CLEAR_SD) / (FOG_SD - CLEAR_SD)));

/**
 * The fog at a coordinate: that of the kind of drink best known there. Not
 * the kind the ground is drawn for (`heightAt`), which is the best liked: a
 * cocktail rated low would leave the fog where it was.
 */
export function fogAt(t: Terrain, x: number, y: number): number {
  return Math.min(...KINDS.map((kind) => fogOf(heightAt(t, x, y, kind).sd)));
}

/** Fog on a grid across the map: `rows[j][i]` is at x = −10 + i·step, y = −10 + j·step, as `sampleTerrain`'s are. */
export interface SampledFog {
  step: number;
  rows: number[][];
}

/** The fog as the map draws it. Coarser than the ground: it has no lines, and the browser smooths it. */
export function sampleFog(t: Terrain, step = 1): SampledFog {
  const at = Array.from({ length: Math.round(20 / step) + 1 }, (_, i) => -10 + i * step);
  return { step, rows: at.map((y) => at.map((x) => fogAt(t, x, y))) };
}

/** How much of the map is clear, 0 to 1, measured where there are drinks: empty corners can never be cleared. */
export function clearShare(t: Terrain, drinks: readonly Drink[] = drinkDatabase): number {
  return drinks.reduce((sum, d) => sum + 1 - fogAt(t, d.x, d.y), 0) / drinks.length;
}

/** The same in whole percent, as every screen says it. */
export const clearPercentOf = (t: Terrain): number => Math.round(clearShare(t) * 100);

/**
 * The drinks whose rating from memory would tell the most about the rest,
 * best first. Each is chosen given the ones before it, so they spread over
 * the map and the kinds of drink instead of crowding one corner. What a
 * rating tells does not depend on what the rating is, so this needs only
 * what is already rated and which drinks are on offer.
 */
export function mostTelling(t: Terrain, offer: readonly Drink[], count: number, about: readonly Drink[] = drinkDatabase): Drink[] {
  const all = [...new Map([...about, ...offer, ...[...settledObservations(t).values()].map((o) => o.drink)].map((d) => [d.name, d])).values()];
  const at = new Map(all.map((d, i) => [d.name, i]));
  const cov = all.map((a) => Float64Array.from(all, (b) => groundBetween(a, b)));
  /** Take a rating into account: what it says of every pair is no longer unknown. */
  const learn = (j: number, noise: number) => {
    const col = Float64Array.from(cov, (row) => row[j]);
    const spread = col[j] + DRINK_SD ** 2 + noise ** 2;
    for (let a = 0; a < all.length; a++) for (let b = 0; b < all.length; b++) cov[a][b] -= (col[a] * col[b]) / spread;
  };
  for (const o of settledObservations(t).values()) learn(at.get(o.drink.name)!, RATING_SD[o.source]);

  const targets = about.map((d) => at.get(d.name)!);
  const left = new Set(offer.map((d) => at.get(d.name)!));
  const chosen: Drink[] = [];
  while (chosen.length < count && left.size > 0) {
    let best = -1;
    let most = -1;
    for (const j of left) {
      const told = targets.reduce((sum, i) => sum + cov[i][j] ** 2, 0) / (cov[j][j] + DRINK_SD ** 2 + RATING_SD.memory ** 2);
      if (told > most) [best, most] = [j, told];
    }
    left.delete(best);
    chosen.push(all[best]);
    learn(best, RATING_SD.memory);
  }
  return chosen;
}

/** How many drinks are asked about at a time. */
export const ASK_AT_ONCE = 8;

/**
 * Drinks to ask someone whether they know: the staples, which most people
 * have met, that would clear the most fog. Not one already rated or already
 * asked (`skip`), nor one with a flavour they avoid, which no menu of theirs
 * would show.
 */
export function drinksToAsk(t: Terrain, aversions: Aversions, skip: ReadonlySet<string>, count = ASK_AT_ONCE): Drink[] {
  const rated = settledObservations(t);
  return mostTelling(t, staples.filter((d) => !rated.has(d.name) && !skip.has(d.name) && !avoids(d, aversions)), count);
}
