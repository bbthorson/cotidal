import type { PourRecord } from '@/lib/atproto/records';
import { pour } from '@/lib/copy';
import { drinkDatabase, type Drink } from '@/lib/drinks/data';
import { quadrantFor } from '@/lib/map/coordinates';
import { neighboursOf } from '@/lib/map/map-draw';
import { compareWith, type Comparison, type Side } from '@/lib/palate/compare';

export interface DrinkView {
  region: ReturnType<typeof quadrantFor>;
  comparison: Comparison | null;
  neighbours: (Drink & { title: string })[];
  lastLine: string | null;
}

/**
 * Pure view model for a drink open in the card (`DrinkPanel`): its quadrant,
 * comparison against your terrain, nearest neighbours on the map, and formatted
 * last-pour summary.
 */
export function buildDrinkView({
  drink,
  side,
  lastPour,
  name,
  locale,
}: {
  drink: Drink;
  side: Side | null;
  lastPour: PourRecord | undefined;
  name: (drinkName: string) => string;
  locale?: string;
}): DrinkView {
  const region = quadrantFor(drink.x, drink.y);
  const comparison = side ? compareWith(side, { kind: 'drink', drink }) : null;
  const neighbours = neighboursOf(drink, drinkDatabase, 5).map((n) => ({ ...n, title: name(n.name) }));
  const lastLine = lastPour
    ? [
        pour.scoreOf(lastPour.rating.hedonic),
        lastPour.isHomePour ? pour.home : lastPour.venue?.entity?.name,
        new Date(lastPour.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return { region, comparison, neighbours, lastLine };
}
