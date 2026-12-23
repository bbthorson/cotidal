import { area as areaCopy, compass, overlays as overlayCopy } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import { insideArea, type Area } from '@/lib/map/area';
import { MAX_MARKS } from '@/lib/map/drawn';
import type { Side } from '@/lib/palate/compare';
import { hedonicsOf, type DrinkRating } from '@/lib/palate/ratings';
import { DRINK_TYPES, splitHomeLanes, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import { rankedForLine } from './group-view';

export { DRINK_TYPES };

/** A drink in a ranked list: its name, what put it there, and your 1–9 rating when you have rated it. */
export interface RankedEntry {
  name: string;
  note: string | null;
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
  /** Whose tastes put them in order, under the title: null when only yours do. */
  line: string | null;
  /** Drinks the map names when no search or comparison overlay overrides them. */
  menu: RankedEntry[];
  /** With an area chosen, every drink listed from it, which is what the map draws; null without one. */
  near: ReadonlySet<string> | null;
}

const WHEELHOUSE_LIMIT = 6;
const WORTH_A_SHOT_LIMIT = 5;
const MENU_LIMIT = 8;

/**
 * Pure view model for where to next's ranked lists: the table's picks
 * (when deciding with others), or two stacked solo lanes — Wheelhouse
 * (safe bets: proven favorites + high-confidence untried, `rating - 0.5 · sd`)
 * and Worth a shot (untried, high uncertainty + plausible upside,
 * `rating + 1.0 · sd`), narrowed to a drink type when one is chosen. With an
 * area chosen it is one list instead, what is inside it, best for you first
 * (nearest first with no taste to rank by).
 */
export function buildHomeLists({
  scored,
  side,
  settled,
  lens,
  drinkType,
  area,
  tableMembers,
  tablePicks,
  reasonFor,
}: {
  scored: readonly Drink[];
  side: Pick<Side, 'terrain' | 'aversions'> | null;
  /** The rating that speaks for each drink you have rated. */
  settled: ReadonlyMap<string, DrinkRating>;
  lens: 'self' | 'with' | 'table';
  drinkType: DrinkType | null;
  area: Area | null;
  tableMembers: readonly TableMember[];
  tablePicks: readonly Drink[];
  reasonFor: (drink: Drink) => string | null;
}): HomeListsView {
  const pool = drinkType ? scored.filter((d) => d.type === drinkType) : scored;
  const toEntry = (d: Drink): RankedEntry => ({
    name: d.name,
    note: reasonFor(d),
    rating: settled.get(d.name)?.hedonic,
  });

  const lanes = side
    ? splitHomeLanes(pool, side.terrain, side.aversions, hedonicsOf(settled), {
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
      near: null,
      line: rankedForLine(tableMembers),
      lists: [
        {
          title: overlayCopy.tableTitle,
          aside: overlayCopy.tableNote,
          drinks: tablePicks.map(toEntry),
          empty: area ? areaCopy.empty : overlayCopy.tableEmpty,
          lead: true,
        },
      ],
    };
  }

  const suffix = drinkType ? ` · ${overlayCopy.types[drinkType]}` : '';
  if (area) {
    const inside = insideArea(pool, area, !!side);
    const drinks = inside.slice(0, MAX_MARKS).map(toEntry);
    return {
      kind,
      line: null,
      menu: drinks.slice(0, MENU_LIMIT),
      near: new Set(drinks.map((d) => d.name)),
      lists: [{ title: `${areaCopy.title}${suffix}`, aside: areaCopy.order(!!side, drinks.length, inside.length), drinks, empty: areaCopy.empty, lead: !!side }],
    };
  }

  return {
    kind,
    menu,
    line: null,
    near: null,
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
