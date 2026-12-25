import { drinkDatabase, type Drink } from '@/lib/drinks/data';
import { foldName } from '@/lib/pours/pour-history';
import { calculateDistance } from '@/lib/palate/scoring';
import { titleOf, type Register } from '@/lib/drinks/register';
import { distanceBetween } from '@/lib/map/coordinates';
import { chart } from '@/lib/copy';

/**
 * Matching, searching, and proximity over `drinkDatabase`.
 *
 * Every caller that turns words — a pour, a menu line, a chat assistant's
 * query — into a `Drink` comes through `matchDrink` / `drinkOf`, so names and
 * aliases mean the same drink everywhere.
 */

/** Case, accents, apostrophes, "&" and punctuation folded away. */
export function normalizeName(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** "Daiquiri (Classic)" → "daiquiri". No two drinks share one (tests/unit/drink-match.test.ts). */
export function baseName(name: string): string {
  return normalizeName(name.replace(/\([^)]*\)/g, ' '));
}

/**
 * The drink a name means: its full name, its name without the parenthetical,
 * or one of its `aliases`. Nothing looser, because a menu item matched to the
 * wrong drink would be ranked with confidence it has not earned, and a pour
 * matched to the wrong drink would move the coordinate the wrong way.
 */
export function matchDrink(input: string, drinks: readonly Drink[] = drinkDatabase): Drink | null {
  const wanted = normalizeName(input);
  if (!wanted) return null;
  return (
    drinks.find((d) => normalizeName(d.name) === wanted) ??
    drinks.find((d) => baseName(d.name) === wanted) ??
    drinks.find((d) => d.aliases?.some((a) => normalizeName(a) === wanted)) ??
    null
  );
}

/**
 * The drink a stored reference means — a pour's `drink`, a menu item's — by
 * its `slug` when it carries one the catalog still has, and otherwise by its
 * name (`matchDrink`).
 */
export function drinkOf(ref: { name: string; slug?: string }, drinks: readonly Drink[] = drinkDatabase): Drink | null {
  const bySlug = ref.slug ? drinks.find((d) => d.slug === ref.slug) : undefined;
  return bySlug ?? matchDrink(ref.name, drinks);
}

/**
 * The alias a search is after, when every word typed begins one of its words:
 * "austin cider" is "Austin Eastciders Original Dry Cider". For finding a
 * drink, never for matching one: a pour or a menu line goes by `matchDrink`.
 */
export function aliasFor(query: string, drink: { aliases?: readonly string[] }): string | null {
  const typed = normalizeName(query).split(' ').filter(Boolean);
  if (typed.length === 0) return null;
  return (
    drink.aliases?.find((alias) => {
      const words = normalizeName(alias).split(' ');
      return typed.every((t) => words.some((w) => w.startsWith(t)));
    }) ?? null
  );
}

/** The alias that found a drink, when the name shown for it does not hold what was typed: said beside it, so a brand is recognised. */
export function foundAs(query: string, drink: { aliases?: readonly string[] }, shown: string): string | null {
  return normalizeName(shown).includes(normalizeName(query)) ? null : aliasFor(query, drink);
}

/**
 * The drinks a search names, in the order given: by name, by alias or part of
 * one (`aliasFor`), by the register's title, or by what is in them ("mezcal",
 * "lime"). Nothing for an empty search.
 */
export function searchDrinks<T extends { name: string; aliases?: readonly string[] }>(query: string, drinks: T[], register: Register): T[] {
  const q = foldName(query);
  if (!q) return [];
  const named = matchDrink(query)?.name ?? null;
  return drinks.filter(
    (d) =>
      d.name === named ||
      aliasFor(query, d) !== null ||
      foldName(titleOf(register, d.name)).includes(q) ||
      foldName(register[d.name]?.build ?? '').includes(q)
  );
}

/**
 * A search of the whole library: what is ranked for you first, in its order,
 * then every other drink it finds (one you avoid, or rated low), in the
 * library's. A search finds a drink; it is the menu that leaves some out.
 */
export function searchLibrary<T extends Drink>(query: string, ranked: readonly T[], register: Register, drinks: readonly Drink[] = drinkDatabase): (T | Drink)[] {
  const inRanked = new Set(ranked.map((d) => d.name));
  return [...searchDrinks(query, [...ranked], register), ...searchDrinks(query, drinks.filter((d) => !inRanked.has(d.name)), register)];
}

/** The places whose name holds what was typed, case and accents aside. */
export function namesMatching<T extends { name: string }>(query: string, places: T[]): T[] {
  const q = foldName(query);
  return places.filter((p) => foldName(p.name).includes(q));
}

/**
 * A bar to offer by the name typed, when no bar listed has exactly that name:
 * its menu opens all the same. `null` when one does, when nothing was typed,
 * or when the words found drinks.
 */
export function unlistedBar(query: string, foundDrinks: boolean, ...lists: { name: string }[][]): string | null {
  const q = foldName(query);
  if (!q || foundDrinks) return null;
  return lists.some((list) => list.some((b) => foldName(b.name) === q)) ? null : query.trim();
}

/** The drinks nearest a point, nearest first, aversions not considered (ties keep the map's order). */
export function closestDrinks(point: { x: number; y: number }, count: number, drinks: Drink[] = drinkDatabase): Drink[] {
  return [...drinks].sort((a, b) => calculateDistance(point, a) - calculateDistance(point, b)).slice(0, count);
}

/** The other drinks placed at exactly the same point as this one. */
export function drinksAtSameSpot(drink: Drink, drinks: Drink[] = drinkDatabase): Drink[] {
  return drinks.filter((d) => d.name !== drink.name && d.x === drink.x && d.y === drink.y);
}

/** Below this, an axis is not worth a word: the drink is level with you on it. */
const LEVEL = 0.5;

/**
 * Which way a drink lies from you and how far, as the chart reads it: the
 * axes' own words ("richer, more savory") and the distance to a tenth.
 */
export function wayTo(from: { x: number; y: number }, to: { x: number; y: number }): { words: string; distance: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const words: string[] = [];
  if (Math.abs(dx) >= LEVEL) words.push(dx < 0 ? chart.way.richer : chart.way.crisper);
  if (Math.abs(dy) >= LEVEL) words.push(dy < 0 ? chart.way.savory : chart.way.sweeter);
  return {
    words: words.length > 0 ? chart.wayOf(words) : chart.way.here,
    distance: distanceBetween(from, to),
  };
}

/**
 * How far apart on an axis, in map points, two places must be for a menu to
 * say so, and where that grows from "a little" to a plain word to "much". The
 * first is under placement's own error (2.9 points), so nothing small is
 * made much of.
 */
const DEGREES = { little: 2, some: 4.5, much: 8 } as const;

/**
 * Which way a drink lies from a taste and how much, in words alone: "a little
 * crisper", "much sweeter and more savory", or right around it. For a list,
 * where `wayTo`'s figure on every row would read as a score.
 */
export function degreesTo(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const along = (d: number, less: string, more: string) => {
    const size = Math.abs(d);
    if (size < DEGREES.little) return [];
    const degree = size < DEGREES.some ? 'little' : size < DEGREES.much ? 'some' : 'much';
    return [{ degree, word: d < 0 ? less : more } as const];
  };
  const ways = [...along(to.x - from.x, chart.way.richer, chart.way.crisper), ...along(to.y - from.y, chart.way.savory, chart.way.sweeter)];
  if (ways.length === 0) return chart.aroundTaste;
  // The same amount both ways is said once.
  if (ways.every((w) => w.degree === ways[0].degree)) return chart.degree[ways[0].degree](chart.both(ways.map((w) => w.word)));
  // The bare word first, so an amount before it is not read as covering both: "more savory, a little crisper".
  const said = ['some', 'much', 'little'] as const;
  ways.sort((a, b) => said.indexOf(a.degree) - said.indexOf(b.degree));
  return chart.wayOf(ways.map((w) => chart.degree[w.degree](w.word)));
}
