import { compass, overlays as overlayCopy } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import type { Side } from '@/lib/palate/compare';
import { hedonicsOf, type DrinkRating } from '@/lib/palate/ratings';
import { DRINK_TYPES, nextDrinks, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import type { MenuPin } from './bar-view';
import { noteFrom } from './drink-note';
import { rankedForLine } from './group-view';

export { DRINK_TYPES };

/** A drink in a ranked list: its name, what put it there, and your 1–9 rating when you have rated it. */
export interface RankedEntry {
  name: string;
  note: string | null;
  rating?: number;
}

export type HomeListKind = 'table' | 'menu';

export interface HomeListView {
  kind: HomeListKind;
  /** Best first; the first is in terracotta. */
  drinks: RankedEntry[];
  /** The same drinks as the map's numbered pins; null at a table, whose map shows where you part instead. */
  pins: MenuPin[] | null;
  /** How many more there are to ask for: not listed, and not on the map. */
  more: number;
  /** Said when there is nothing to list. */
  empty: string;
  /** Whose tastes put them in order, under the title: null when only yours do. */
  line: string | null;
  /** With others on the map, the drink the main button picks: the best for everyone, until one of these is picked. */
  pick: string | null;
}

/** How many are listed before more are asked for: what a phone shows without scrolling, with the bars near you after them. */
const FIRST_SHOWN = 4;

/** With no taste to rank by, as many as the list is long with one. */
const LIST_LENGTH = 6;

/**
 * Pure view model for the drinks listed with no bar chosen: the table's picks
 * when deciding with others, or what to try next (`nextDrinks`), some close to
 * your taste and some worth a shot, narrowed to a drink type when one is
 * chosen. The first few until `all` are asked for. The card's rows and the
 * map's pins are this one list.
 */
export function buildHomeList({
  scored,
  side,
  settled,
  lens,
  drinkType,
  tableMembers,
  tablePicks,
  all = false,
  rough = false,
  picked = null,
  reasonFor,
  likeFor,
}: {
  scored: readonly Drink[];
  side: Pick<Side, 'terrain' | 'aversions' | 'point'> | null;
  /** The rating that speaks for each drink you have rated. */
  settled: ReadonlyMap<string, DrinkRating>;
  lens: 'self' | 'with' | 'table';
  drinkType: DrinkType | null;
  tableMembers: readonly TableMember[];
  tablePicks: readonly Drink[];
  all?: boolean;
  /** Your taste is two answers old, which a list made with others says. */
  rough?: boolean;
  /** The drink picked and waiting to be rated. */
  picked?: string | null;
  reasonFor: (drink: Drink) => string | null;
  /** The drink you liked that is nearest, by title. */
  likeFor: (drink: { x: number; y: number; name: string }) => string | null;
}): HomeListView {
  const entry = (d: Drink, note: string | null): RankedEntry => ({ name: d.name, note, rating: settled.get(d.name)?.hedonic });

  if (lens !== 'self') {
    const line = rankedForLine(tableMembers);
    return {
      kind: 'table',
      drinks: tablePicks.map((d) => entry(d, reasonFor(d))),
      pins: null,
      more: 0,
      empty: overlayCopy.tableEmpty,
      line: line && rough ? overlayCopy.rankedRoughly(line) : line,
      pick: tablePicks.some((d) => d.name === picked) ? null : (tablePicks[0]?.name ?? null),
    };
  }

  const pool = drinkType ? scored.filter((d) => d.type === drinkType) : scored;
  const { close, further } = side ? nextDrinks(pool, side.terrain, side.aversions, hedonicsOf(settled)) : { close: pool.slice(0, LIST_LENGTH), further: [] };
  const note = side ? noteFrom(side, likeFor) : () => null;
  const rows = [
    ...close.map((drink) => ({ drink, note: note(drink) })),
    ...further.map((drink) => ({ drink, note: compass.worthAShot(note(drink) ?? '') })),
  ];
  const listed = all ? rows : rows.slice(0, FIRST_SHOWN);
  return {
    kind: 'menu',
    drinks: listed.map((row) => entry(row.drink, row.note)),
    more: rows.length - listed.length,
    pins: listed.map(({ drink }, i) => ({ drink, rank: i + 1, lead: i === 0 })),
    empty: compass.noDrinks,
    line: null,
    pick: null,
  };
}
