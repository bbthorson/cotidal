import { RECOLLECTION_COLLECTION } from '../atproto/vocab';
import { nameKey } from '../drinks/producers';
import { drinkOf } from '../drinks/search';

/**
 * What a rating is, wherever it came from: the one home for the difference
 * between a drink rated as it was drunk (`app.cotidal.pour`) and one rated
 * from memory (`app.cotidal.recollection`).
 *
 * The rest of the app takes a list of ratings and asks here where each came
 * from (`sourceOf`), how far to trust it (`RATING_SD`) and which one speaks
 * for a drink rated more than once (`settle`). A new source is a new entry in
 * `RATING_SD`, not a new branch in the terrain, the menus or the map.
 */

export type RatingSource = 'pour' | 'memory';

/**
 * How much one rating of a drink can differ from the next of the same drink,
 * in rating points (one standard deviation), by where it came from. A memory
 * is the less certain of the two, never a lower score: at 2, a drink
 * remembered as a 9 and then rated 4 stands at about 5
 * (`tests/unit/ratings.test.ts`). Neither is calibrated yet: pours of drinks
 * first rated from memory are what will measure the second.
 */
export const RATING_SD: Record<RatingSource, number> = { pour: 1, memory: 2 };

/**
 * A rating as any reader needs it: a pour or a recollection as recorded, or
 * the part of one kept from someone's public repository. With no `$type` it
 * is a pour.
 */
export interface RatedRecord {
  $type?: string;
  drink: { name: string; slug?: string };
  rating: { hedonic: number };
  createdAt?: string;
}

/** A drink's rating, and where it came from. */
export interface DrinkRating {
  hedonic: number;
  source: RatingSource;
}

export const sourceOf = (r: { $type?: string }): RatingSource => (r.$type === RECOLLECTION_COLLECTION ? 'memory' : 'pour');

/** The drink a rating is of, by its name on the map (slug, then name), or as it was typed. */
export const ratedDrinkName = (r: Pick<RatedRecord, 'drink'>): string => drinkOf(r.drink)?.name ?? r.drink.name;

/** Of one drink's ratings, newest first, the one that speaks for it: the latest pour, or with none the latest memory. */
export function settledOf<T>(newestFirst: readonly T[], source: (item: T) => RatingSource): T | undefined {
  return newestFirst.find((item) => source(item) === 'pour') ?? newestFirst[0];
}

/** Each drink's settled rating (`settledOf`), from a list newest first. */
export function settle<T>(newestFirst: readonly T[], drinkName: (item: T) => string, source: (item: T) => RatingSource): Map<string, T> {
  const byDrink = new Map<string, T[]>();
  for (const item of newestFirst) {
    const name = drinkName(item);
    const own = byDrink.get(name);
    if (own) own.push(item);
    else byDrink.set(name, [item]);
  }
  return new Map([...byDrink].map(([name, own]) => [name, settledOf(own, source)!]));
}

/** The latest recollection of each drink, by its name on the map: a newer opinion stands in place of an older one. */
export const currentRecollections = <T extends RatedRecord>(newestFirst: readonly T[]): Map<string, T> =>
  settle(newestFirst, ratedDrinkName, sourceOf);

/**
 * Everything someone has rated, as the terrain and the menus read it: every
 * pour, then each drink's latest recollection. Both lists come newest first,
 * as a repository lists them. A pour does not remove a memory of the same
 * drink; it outweighs it.
 */
export function tasteRatings<P extends RatedRecord, R extends RatedRecord>(pours: readonly P[], recollections: readonly R[]): (P | R)[] {
  return [...pours, ...currentRecollections(recollections).values()];
}

/** The rating that speaks for each drink, by its name on the map (`tasteRatings`' order). */
export function settledRatings(ratings: readonly RatedRecord[]): Map<string, DrinkRating> {
  return new Map([...settle(ratings, ratedDrinkName, sourceOf)].map(([name, r]) => [name, { hedonic: r.rating.hedonic, source: sourceOf(r) }]));
}

/** The score that speaks for each name a drink was rated under (`nameKey`): what you gave White Claw is not what you gave Truly. */
export const nameScores = (ratings: readonly RatedRecord[]): Map<string, number> =>
  new Map([...settle(ratings, (r) => nameKey(r.drink.name, ratedDrinkName(r)), sourceOf)].map(([key, r]) => [key, r.rating.hedonic]));

/** Only the scores, for rules that treat a drink as rated however it was. */
export const hedonicsOf = (settled: ReadonlyMap<string, DrinkRating>): Map<string, number> =>
  new Map([...settled].map(([name, r]) => [name, r.hedonic]));
