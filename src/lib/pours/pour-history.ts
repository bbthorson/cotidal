import type { PourRecord } from '@/lib/atproto/records';
import { drinkOf } from '@/lib/drinks/search';

/** Folded for matching: case and accents aside. */
export const foldName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

export interface BarVisits {
  /** As first typed, newest pour's spelling. */
  name: string;
  pours: number;
  /** ISO time of the latest pour there. */
  last: string;
}

/**
 * The bars your pours name, most recent first. "Attaboy" and "attaboy " are
 * one bar. Pours at home are not at a bar.
 */
export function barsFromPours(pours: PourRecord[]): BarVisits[] {
  const byName = new Map<string, BarVisits>();
  for (const p of pours) {
    const name = p.isHomePour ? null : p.venue?.entity?.name?.trim();
    if (!name) continue;
    const bar = byName.get(foldName(name)) ?? { name, pours: 0, last: p.createdAt };
    bar.pours += 1;
    if (p.createdAt > bar.last) bar.last = p.createdAt;
    byName.set(foldName(name), bar);
  }
  return [...byName.values()].sort((a, b) => b.last.localeCompare(a.last));
}

/** Names of the bars you have poured at, most recent first: the "Recently" chips. */
export function recentBarNames(pours: PourRecord[], limit?: number): string[] {
  const names = barsFromPours(pours).map((b) => b.name);
  return limit === undefined ? names : names.slice(0, limit);
}

/** The latest pour of each drink on the map, by its name on the map. A pour of a drink with no match is left out. */
export function lastPourByDrink(pours: PourRecord[]): Map<string, PourRecord> {
  const byName = new Map<string, PourRecord>();
  for (const p of pours) {
    const drink = drinkOf(p.drink);
    if (!drink) continue;
    const prev = byName.get(drink.name);
    if (!prev || new Date(p.createdAt) > new Date(prev.createdAt)) byName.set(drink.name, p);
  }
  return byName;
}

/** What the log adds up to: how many pours and bars, the first pour, and the best-rated (of a tie, the one nearest the top of the list). */
export function logTotals(pours: PourRecord[]): {
  pours: number;
  bars: number;
  first: PourRecord | null;
  best: PourRecord | null;
} {
  return {
    pours: pours.length,
    bars: barsFromPours(pours).length,
    first: pours.length > 0 ? pours[pours.length - 1] : null,
    best: pours.reduce<PourRecord | null>((top, p) => (!top || p.rating.hedonic > top.rating.hedonic ? p : top), null),
  };
}
