import { drinkDatabase, type Drink } from '../drinks/data';
import type { Side } from './compare';
import { HEIGHT_BAND } from './scoring';
import { avoids } from './taste-reading';
import { drinkHeight } from './terrain';

/** What more answers did to your map: the drinks that rose and fell on it, the most moved first. */
export interface AnswersEffect {
  rose: Drink[];
  fell: Drink[];
}

/**
 * Measured from the ground before and after, as a rating's is
 * (`ratingEffect`): a drink has moved once it changes by `HEIGHT_BAND`, and
 * one you avoid now is left out, as it is from your menu.
 */
export function answersEffect(before: Side, after: Side, drinks: readonly Drink[] = drinkDatabase): AnswersEffect {
  const changes = drinks
    .filter((d) => !avoids(d, after.aversions))
    .map((drink) => ({ drink, by: drinkHeight(after.terrain, drink).rating - drinkHeight(before.terrain, drink).rating }));
  const went = (sign: 1 | -1) =>
    changes
      .filter(({ by }) => by * sign >= HEIGHT_BAND)
      .sort((a, b) => (b.by - a.by) * sign)
      .map(({ drink }) => drink);
  return { rose: went(1), fell: went(-1) };
}
