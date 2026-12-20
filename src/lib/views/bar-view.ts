import { addMenuLine, addMenuLines, type MenuItem, type RankedDrink } from '@/lib/drinks/menu-rank';
import { summarizeCoverage } from '@/lib/drinks/menu-audit';
import { osmPlaceHref } from '@/lib/drinks/osm';
import type { Drink } from '@/lib/drinks/data';
import type { Register } from '@/lib/drinks/register';
import { filterDrinksByType, rankForTable, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import { compass, mcp } from '@/lib/copy';
import type { RankedEntry } from './home-view';

export type MenuCoverage = ReturnType<typeof summarizeCoverage>;

export interface BarView {
  bar: string | null;
  isGroup: boolean;
  displayRanked: Drink[];
  rankedEntries: RankedEntry[];
  footprint: MenuCoverage;
  placeHref: string | null;
}

/**
 * Pure view model for an open bar's menu (`MenuView`): resolves group vs solo
 * ranking (`rankForTable`), crosses the active drink-type chip, formats ranked
 * rows with ratings, and computes region coverage.
 */
export function buildBarView({
  venueName,
  venueOsmId,
  typedBar,
  items,
  ranked,
  ratings,
  drinkType,
  tableMembers,
  reasonFor,
}: {
  venueName: string | null;
  venueOsmId?: string;
  typedBar: string;
  items: readonly MenuItem[];
  ranked: readonly RankedDrink[];
  ratings?: ReadonlyMap<string, number>;
  drinkType?: DrinkType | null;
  tableMembers?: readonly TableMember[];
  reasonFor: (drink: Drink) => string;
}): BarView {
  const bar = (venueName ?? typedBar).trim() || null;
  const isGroup = !!tableMembers && tableMembers.length >= 2;
  const base = !isGroup || !tableMembers ? ranked.map((r) => r.drink) : rankForTable([...tableMembers], ranked.map((r) => r.drink));
  const displayRanked = filterDrinksByType(base, drinkType ?? null);
  const cautions = new Map(ranked.map((r) => [r.drink.name, r.cautions]));
  const rankedEntries: RankedEntry[] = displayRanked.map((drink) => {
    const flags = isGroup ? [] : cautions.get(drink.name) ?? [];
    const reason = reasonFor(drink);
    return {
      name: drink.name,
      note: flags.length ? `${reason} · ${compass.atMenu.clashes(flags.map((key) => mcp.flavours[key]))}` : reason,
      rating: ratings?.get(drink.name),
    };
  });
  const footprint = summarizeCoverage([...items]);
  const placeHref = venueOsmId ? osmPlaceHref(venueOsmId) : null;

  return { bar, isGroup, displayRanked, rankedEntries, footprint, placeHref };
}

export const appendBarLine = (prev: MenuItem[], line: string, register: Register): MenuItem[] =>
  addMenuLine(prev, line, register);

export const appendBarLines = (prev: MenuItem[], text: string, register: Register): MenuItem[] =>
  addMenuLines(prev, text, register);
