import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { pour } from '@/lib/copy';
import { drinkDatabase, type Drink } from '@/lib/drinks/data';
import { drinksAtSameSpot } from '@/lib/drinks/search';
import { quadrantFor } from '@/lib/map/coordinates';
import { neighboursOf } from '@/lib/map/map-draw';
import { compareWith, type Comparison, type Side } from '@/lib/palate/compare';

export interface DrinkView {
  /** The brand it was opened as, or the drink's own name. */
  title: string;
  region: ReturnType<typeof quadrantFor>;
  comparison: Comparison | null;
  /** The nearest five, or every drink on the same spot when that is more. */
  neighbours: (Drink & { title: string })[];
  /** What it is, in one line: "Cocktail · Gin · Campari · Sweet vermouth", or its type alone with no build written up. Opened as a brand, which drink it is. */
  kind: string;
  lastLine: string | null;
  /** What you said of it from memory, and when. */
  recalledLine: string | null;
}

/**
 * Pure view model for a drink open in the card (`DrinkPanel`): its quadrant,
 * comparison against your terrain, nearest neighbours on the map, and what
 * you last said of it: poured, and from memory.
 */
export function buildDrinkView({
  drink,
  side,
  lastPour,
  recalled,
  name,
  build,
  brand = null,
  locale,
}: {
  drink: Drink;
  brand?: string | null;
  side: Side | null;
  lastPour: PourRecord | undefined;
  recalled?: RecollectionRecord;
  name: (drinkName: string) => string;
  /** Its build as one line (`RegisterEntry.build`). */
  build?: string;
  locale?: string;
}): DrinkView {
  const region = quadrantFor(drink.x, drink.y);
  const comparison = side ? compareWith(side, { kind: 'drink', drink }) : null;
  const neighbours = neighboursOf(drink, drinkDatabase, Math.max(5, drinksAtSameSpot(drink).length)).map((n) => ({ ...n, title: name(n.name) }));
  const kind = brand ? name(drink.name) : [drink.type, build].filter(Boolean).join(' · ');
  const said = (r: PourRecord | RecollectionRecord, where?: string) =>
    [pour.scoreOf(r.rating.hedonic), where, new Date(r.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })]
      .filter(Boolean)
      .join(' · ');
  const lastLine = lastPour ? said(lastPour, lastPour.isHomePour ? pour.home : lastPour.venue?.entity?.name) : null;
  const recalledLine = recalled ? said(recalled) : null;

  return { title: brand ?? name(drink.name), region, comparison, neighbours, kind, lastLine, recalledLine };
}
