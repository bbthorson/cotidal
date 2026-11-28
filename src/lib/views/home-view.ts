import { compass, overlays as overlayCopy } from '@/lib/copy';
import type { PourRecord } from '@/lib/atproto/records';
import type { Drink } from '@/lib/drinks/data';
import { DRINK_TYPES, type DrinkType, type exploreFrontier, type TableMember } from '@/lib/palate/overlays';
import { LIKED_AT } from '@/lib/palate/scoring';

export { DRINK_TYPES };
type Frontier = ReturnType<typeof exploreFrontier>;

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

export type HomeListsKind = 'table' | 'explore' | 'menu';

export interface HomeListsView {
  kind: HomeListsKind;
  lists: HomeList[];
  /** Drinks the map names when no search or comparison overlay overrides them. */
  menu: RankedEntry[];
}

const AGAIN_LIMIT = 5;
const NEW_LIMIT = 8;

/**
 * Pure view model for where to next's ranked lists: the table's picks
 * (with someone or a table), the edge of what you know (Uncharted), or two
 * lanes — Again (your highs, rated 7+) and New (untried, ranked for you),
 * narrowed to a drink type when one is chosen.
 */
export function buildHomeLists({
  scored,
  lastPour,
  lens,
  drinkType,
  tableMembers,
  tablePicks,
  frontier,
  reasonFor,
}: {
  scored: readonly Drink[];
  lastPour: ReadonlyMap<string, PourRecord>;
  lens: 'self' | 'with' | 'table' | 'explore';
  drinkType: DrinkType | null;
  tableMembers: readonly TableMember[];
  tablePicks: readonly Drink[];
  frontier: Frontier | null;
  reasonFor: (drink: Drink) => string;
}): HomeListsView {
  const pool = drinkType ? scored.filter((d) => d.type === drinkType) : scored;
  const toEntry = (d: Drink): RankedEntry => ({
    name: d.name,
    note: reasonFor(d),
    rating: lastPour.get(d.name)?.rating.hedonic,
  });

  const again = pool
    .filter((d) => (lastPour.get(d.name)?.rating.hedonic ?? 0) >= LIKED_AT)
    .slice(0, AGAIN_LIMIT)
    .map(toEntry);
  const fresh = pool
    .filter((d) => !lastPour.has(d.name))
    .slice(0, NEW_LIMIT)
    .map(toEntry);
  const menu = [...again, ...fresh].slice(0, NEW_LIMIT);

  const kind: HomeListsKind =
    lens === 'table' || lens === 'with' ? 'table' : lens === 'explore' && frontier ? 'explore' : 'menu';

  const entries = (drinks: readonly Drink[]): RankedEntry[] => drinks.map(toEntry);

  if (kind === 'table') {
    return {
      kind,
      menu,
      lists: [
        {
          title: overlayCopy.tableTitle(tableMembers.length),
          aside: overlayCopy.tableNote,
          drinks: entries(tablePicks),
          empty: overlayCopy.tableEmpty,
          lead: true,
        },
      ],
    };
  }

  if (kind === 'explore' && frontier) {
    return {
      kind,
      menu,
      lists: [
        {
          title: overlayCopy.exploreNearTitle,
          aside: overlayCopy.exploreNearNote,
          drinks: entries(frontier.nearUntried),
          empty: overlayCopy.exploreEmpty,
          lead: true,
        },
        {
          title: overlayCopy.exploreEdgeTitle,
          aside: overlayCopy.exploreEdgeNote,
          drinks: entries(frontier.pastEdge),
          lead: false,
        },
      ].filter((l) => l.empty || l.drinks.length > 0),
    };
  }

  const suffix = drinkType ? ` · ${overlayCopy.types[drinkType]}` : '';
  return {
    kind,
    menu,
    lists: [
      {
        title: `${compass.againTitle}${suffix}`,
        aside: compass.againNote,
        drinks: again,
        lead: true,
      },
      {
        title: `${compass.newTitle}${suffix}`,
        aside: compass.newNote,
        drinks: fresh,
        empty: compass.noDrinks,
        lead: again.length === 0,
      },
    ].filter((l) => l.empty || l.drinks.length > 0),
  };
}
