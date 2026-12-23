import { drinkDatabase, type Drink } from '../drinks/data';
import { matchDrink } from '../drinks/search';
import type { Side } from './compare';
import { clearPercentOf } from './fog';
import { HEIGHT_BAND } from './scoring';
import { avoids } from './taste-reading';
import { drinkHeight } from './terrain';

/**
 * What a rating did to your map: the other drinks it lifted or lowered, and
 * how much of the map it filled in. Measured from the ground before and after, never
 * guessed from the score: a 7 where the ground stood at 8 lowers it.
 */
export interface RatingEffect {
  /**
   * Which way the rated drink went, and others with it; `held` when no other
   * drink moved enough to count; `unread` when the ground never took the rating in (a drink not on the
   * map, or a pour kept off your log for a bar).
   */
  way: 'rose' | 'fell' | 'held' | 'unread';
  /** The other drinks that went the same way, the most changed first. */
  drinks: Drink[];
  /** How much of the map is clear, in whole percent. */
  clear: { before: number; after: number };
}

/**
 * Compare your taste before and after rating a drink. A drink has moved once
 * it changes by `HEIGHT_BAND`, the least that can reorder a menu. One with a
 * flavour you avoid is left out, as it is from your menu.
 */
export function ratingEffect(before: Side, after: Side, ratedName: string, drinks: readonly Drink[] = drinkDatabase): RatingEffect {
  const clear = { before: clearPercentOf(before.terrain), after: clearPercentOf(after.terrain) };
  const rated = matchDrink(ratedName);
  const [was, is] = [before, after].map((side) => rated && drinkHeight(side.terrain, rated));
  // Taken in, a rating makes its own drink surer; a memory put in place of an older one is as sure, but moves it.
  if (!rated || !was || !is || (is.sd === was.sd && is.rating === was.rating)) return { way: 'unread', drinks: [], clear };

  const change = (d: Drink) => drinkHeight(after.terrain, d).rating - drinkHeight(before.terrain, d).rating;
  const sign = Math.sign(is.rating - was.rating);
  const moved = drinks
    .filter((d) => d.name !== rated.name && !avoids(d, after.aversions))
    .map((drink) => ({ drink, by: change(drink) * sign }))
    .filter(({ by }) => by >= HEIGHT_BAND)
    .sort((a, b) => b.by - a.by)
    .map(({ drink }) => drink);
  return { way: moved.length === 0 ? 'held' : sign > 0 ? 'rose' : 'fell', drinks: moved, clear };
}
