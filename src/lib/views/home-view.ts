import { compass, overlays as overlayCopy } from '@/lib/copy';
import type { PourRecord } from '@/lib/atproto/records';
import type { Drink } from '@/lib/drinks/data';
import type { Side } from '@/lib/palate/compare';
import { DRINK_TYPES, splitHomeLanes, type DrinkType, type TableMember } from '@/lib/palate/overlays';

export { DRINK_TYPES };

/** A drink in a ranked list: its name, what put it there, and optional latest 1–9 rating. */
export interface RankedEntry {
  name: string;
  note: string;
  rating?: number;
}

/** One ranked list in where to next, titled. */
export interface HomeList {
  title: string;
  aside?: string;
  drinks: RankedEntry[];
  /** Said when the list is empty; a list without one is left out instead. */
  empty?: string;
  /** The first is yours above all: terracotta. */
  lead: boolean;
}

export type HomeListsKind = 'table' | 'menu';

export interface HomeListsView {
  kind: HomeListsKind;
  lists: HomeList[];
  /** Drinks the map names when no search or comparison overlay overrides them. */
  menu: RankedEntry[];
}

const WHEELHOUSE_LIMIT = 6;
const WORTH_A_SHOT_LIMIT = 5;
const MENU_LIMIT = 8;

/**
 * Pure view model for where to next's ranked lists: the table's picks
 * (when deciding with others), or two stacked solo lanes — Wheelhouse
 * (safe bets: proven favorites + high-confidence untried, `rating - 0.5 · sd`)
 * and Worth a shot (untried, high uncertainty + plausible upside,
 * `rating + 1.0 · sd`), narrowed to a drink type when one is chosen.
 */
export function buildHomeLists({
  scored,
  side,
  lastPour,
  lens,
  drinkType,
  tableMembers,
  tablePicks,
  reasonFor,
}: {
  scored: readonly Drink[];
  side: Pick<Side, 'terrain' | 'aversions'> | null;
  lastPour: ReadonlyMap<string, PourRecord>;
  lens: 'self' | 'with' | 'table';
  drinkType: DrinkType | null;
  tableMembers: readonly TableMember[];
  tablePicks: readonly Drink[];
  reasonFor: (drink: Drink) => string;
}): HomeListsView {
  const pool = drinkType ? scored.filter((d) => d.type === drinkType) : scored;
  const toEntry = (d: Drink): RankedEntry => ({
    name: d.name,
    note: reasonFor(d),
    rating: lastPour.get(d.name)?.rating.hedonic,
  });

  const rated = new Map<string, number>();
  for (const [name, pour] of lastPour) {
    rated.set(name, pour.rating.hedonic);
  }

  const lanes = side
    ? splitHomeLanes(pool, side.terrain, side.aversions, rated, {
        wheelhouse: WHEELHOUSE_LIMIT,
        worthAShot: WORTH_A_SHOT_LIMIT,
      })
    : { wheelhouse: pool.slice(0, WHEELHOUSE_LIMIT), worthAShot: [] };

  const wheelhouse = lanes.wheelhouse.map(toEntry);
  const worthAShot = lanes.worthAShot.map(toEntry);
  const menu = [...wheelhouse, ...worthAShot].slice(0, MENU_LIMIT);

  const kind: HomeListsKind = lens === 'table' || lens === 'with' ? 'table' : 'menu';

  if (kind === 'table') {
    return {
      kind,
      menu,
      lists: [
        {
          title: overlayCopy.tableTitle(tableMembers.length),
          aside: overlayCopy.tableNote,
          drinks: tablePicks.map(toEntry),
          empty: overlayCopy.tableEmpty,
          lead: true,
        },
      ],
    };
  }

  const suffix = drinkType ? ` · ${overlayCopy.types[drinkType]}` : '';
  return {
    kind,
    menu,
    lists: [
      {
        title: `${compass.wheelhouseTitle}${suffix}`,
        aside: compass.wheelhouseNote,
        drinks: wheelhouse,
        empty: compass.noDrinks,
        lead: true,
      },
      {
        title: `${compass.worthAShotTitle}${suffix}`,
        aside: compass.worthAShotNote,
        drinks: worthAShot,
        lead: false,
      },
    ].filter((l) => l.empty || l.drinks.length > 0),
  };
}
