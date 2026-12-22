import { addMenuLine, addMenuLines, type MenuItem, type RankedDrink } from '@/lib/drinks/menu-rank';
import { summarizeCoverage } from '@/lib/drinks/menu-audit';
import { normalizeName } from '@/lib/drinks/search';
import { osmPlaceHref } from '@/lib/drinks/osm';
import type { PlacedDrink } from '@/lib/drinks/data';
import { titleOf, type Register } from '@/lib/drinks/register';
import { quadrantFor } from '@/lib/map/coordinates';
import { filterDrinksByType, rankForTable, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import { chart, compass, mcp, overlays as overlayCopy } from '@/lib/copy';
import type { RankedEntry } from './home-view';

export type MenuCoverage = ReturnType<typeof summarizeCoverage>;

/** A menu's drink in its ranked list, with what is said of it when it is the pick. */
export interface MenuEntry extends RankedEntry {
  answer: string;
}

/** How a bar's own drink got its place, in words; null for one from the library. */
function placedBy(drink: PlacedDrink, register: Register): string | null {
  if (!drink.estimate) return null;
  // Two names say it: a third only makes it longer.
  return compass.atMenu.placedBy[drink.estimate.from](drink.estimate.like.slice(0, 2).map((d) => titleOf(register, d.name)));
}

export interface BarView {
  bar: string | null;
  isGroup: boolean;
  displayRanked: PlacedDrink[];
  rankedEntries: MenuEntry[];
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
  register,
}: {
  venueName: string | null;
  venueOsmId?: string;
  typedBar: string;
  items: readonly MenuItem[];
  ranked: readonly RankedDrink[];
  ratings?: ReadonlyMap<string, number>;
  drinkType?: DrinkType | null;
  tableMembers?: readonly TableMember[];
  reasonFor: (drink: PlacedDrink) => string;
  register: Register;
}): BarView {
  const bar = (venueName ?? typedBar).trim() || null;
  const isGroup = !!tableMembers && tableMembers.length >= 2;
  const base = !isGroup || !tableMembers ? ranked.map((r) => r.drink) : rankForTable([...tableMembers], ranked.map((r) => r.drink));
  const displayRanked = filterDrinksByType(base, drinkType ?? null);
  const of = new Map(ranked.map((r) => [r.drink.name, r]));
  const rankedEntries: MenuEntry[] = displayRanked.map((drink) => {
    const line = of.get(drink.name);
    const flags = isGroup ? [] : line?.cautions ?? [];
    const reason = reasonFor(drink);
    const rest = [
      placedBy(drink, register),
      line?.item.nonAlcoholic ? compass.atMenu.zeroProof : null,
      flags.length ? compass.atMenu.clashes(flags.map((key) => mcp.flavours[key])) : null,
    ].filter((part) => part !== null);
    const note = [reason, ...rest].join(' · ');
    const why = isGroup && tableMembers
      ? overlayCopy.groupMenuNote(tableMembers.length)
      : note === chart.reason([])
        ? compass.atMenu.quizReason(quadrantFor(drink.x, drink.y).name)
        : note;
    return {
      name: drink.name,
      note,
      rating: ratings?.get(drink.name),
      answer: drink.estimate ? `${why}${why.endsWith('.') ? '' : '.'} ${compass.atMenu.estimateNote}` : why,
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

/** The menu's ranked drinks a search finds: those the library's search found, and any line whose name or ingredients say it. */
export function menuMatching(query: string, ranked: readonly RankedDrink[], hits: readonly { name: string }[]): RankedDrink[] {
  const wanted = normalizeName(query);
  if (!wanted) return [];
  const found = new Set(hits.map((d) => d.name));
  return ranked.filter((r) => found.has(r.drink.name) || normalizeName(`${r.item.label} ${r.item.description ?? ''}`).includes(wanted));
}
