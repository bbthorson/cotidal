import { compass } from '../copy';
import { drinkDatabase, type Drink, type Estimate, type PlacedDrink } from './data';
import { classicInName, detectAversions, extractPrimitives, styleInName } from './ingredient-match';
import type { MenuItem } from './menu-rank';
import { nameKey } from './producers';
import { baseName, matchDrink } from './search';

/**
 * Where a drink the library does not have sits on the map, as an estimate:
 * the one place that weighs what is known of it. Three things can place it:
 *
 * - **What is in it** (`placeDirectional`), when the menu says.
 * - **The drinks it tastes most like**: the classic its name builds on, or up
 *   to three named by whoever read the line for us, a model
 *   (`menu-reader.server.ts`) or the assistant calling `rank_menu`. They name
 *   drinks; the coordinates are always ours.
 * - **The style it is a bottle of**: a wine, beer, cider or spirit stands
 *   where its style does.
 *
 * Every estimate carries how far off it may be (`Estimate.spread`), which
 * `drinkHeight` allows for. With nothing to go on, there is no estimate.
 */

/**
 * One standard deviation on each axis, in map points, measured on the 94
 * cocktails with a written recipe, each placed without itself
 * (docs/generation.md, Placing any drink). A bottle's distance from its style
 * is a judgement: nothing here measures it.
 */
export const SPREAD = { ingredients: 3.5, similar: 3.4, both: 3, style: 1.5 } as const;

/** The most drinks a reading may name, and how much each counts, closest first. */
export const MAX_LIKE = 3;
const LIKE_WEIGHT = [3, 2, 1] as const;

/** The middle of the drinks it tastes most like, the closest counting most. */
function amid(like: readonly Drink[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let sum = 0;
  like.forEach((d, i) => {
    x += d.x * LIKE_WEIGHT[i];
    y += d.y * LIKE_WEIGHT[i];
    sum += LIKE_WEIGHT[i];
  });
  return { x: x / sum, y: y / sum };
}

/** What a menu line says a drink is: its name, and what is in it. */
const textOf = (item: Pick<MenuItem, 'label' | 'description'>) => `${item.label} ${item.description ?? ''}`.trim();

/**
 * A zero-proof Negroni is not the Negroni, and everything finds a drink by
 * its name: a line that would answer to a library drink's name says what it is.
 */
const ownName = (item: MenuItem) => (matchDrink(item.label) ? compass.atMenu.zeroProofName(item.label) : item.label);

/**
 * A menu line the library does not have, placed; null with nothing to place
 * it by. `read` is what a reader said it tastes most like, closest first.
 */
export function placeHouse(item: MenuItem, read: readonly Drink[] = []): PlacedDrink | null {
  if (item.drink) return null;
  const { directional } = item;
  // A classic in the name was already checked against the ingredients (`suggestClosestDrink`).
  const named = item.relative && classicInName(item.label)?.name === item.relative.name ? item.relative : styleInName(item);
  const like = read.length > 0 ? read.slice(0, MAX_LIKE) : named ? [named] : [];
  const flags = detectAversions(textOf(item));
  const place = (type: Drink['type'], at: { x: number; y: number }, estimate: Estimate, of?: Drink): PlacedDrink => ({
    name: ownName(item),
    type,
    ...at,
    hasSmoke: flags.smoke || !!of?.hasSmoke,
    isBitter: flags.bitter || !!of?.isBitter,
    hasAnise: flags.anise || !!of?.hasAnise,
    tags: [],
    estimate,
  });

  const [closest] = like;
  if (closest && closest.type !== 'Cocktail' && !directional) {
    return place(closest.type, { x: closest.x, y: closest.y }, { from: 'style', spread: SPREAD.style, like: [closest] }, closest);
  }
  if (closest) {
    const near = amid(like);
    const at = directional ? { x: (near.x + directional.x) / 2, y: (near.y + directional.y) / 2 } : near;
    return place('Cocktail', at, { from: 'similar', spread: directional ? SPREAD.both : SPREAD.similar, like });
  }
  if (directional) return place('Cocktail', { x: directional.x, y: directional.y }, { from: 'ingredients', spread: SPREAD.ingredients, like: [] });
  return null;
}

/** What a line was read as, by the line (`readingLine`): the slugs of the drinks it tastes most like, or none. */
export type MenuReadings = Readonly<Record<string, readonly string[]>>;

/** The most lines read at once, and the most of each: a long wine list goes in turns. */
export const MAX_READ_LINES = 40;
export const MAX_READ_LINE = 300;

/** A menu line as a reader is given it, and as its reading is kept: section, name, and what is in it. */
export const readingLine = (item: MenuItem): string =>
  [item.section ? `${item.section}: ` : '', item.label, item.description ? ` — ${item.description}` : '']
    .join('').replace(/\s+/g, ' ').slice(0, MAX_READ_LINE).trim();

/** Whether every ingredient a line lists is one we know. */
const knowsAllOf = (description: string) =>
  description.split(/[,;+&]|\band\b/i).map((part) => part.trim()).filter(Boolean).every((part) => extractPrimitives(part).length > 0);

/**
 * Whether a line is worth someone else's reading: not in the library, no
 * style in its name, and with an ingredient we do not know, or none listed.
 * Where we know them all, a reading picks no better a drink.
 */
export function needsReading(item: MenuItem): boolean {
  if (item.drink || item.house?.estimate?.from === 'style') return false;
  return !item.directional || !knowsAllOf(item.description ?? '');
}

/** The lines still to be read, once each. */
export const unreadLines = (items: readonly MenuItem[], readings: MenuReadings): string[] =>
  [...new Set(items.filter(needsReading).map(readingLine))].filter((line) => !Object.hasOwn(readings, line));

/** The drinks a kept reading names. A slug the library no longer has is dropped. */
export const drinksRead = (item: MenuItem, readings: MenuReadings): Drink[] =>
  (readings[readingLine(item)] ?? []).flatMap((slug) => drinkDatabase.find((d) => d.slug === slug) ?? []);

/** The menu with each line placed by what it was read as. `likeOf` answers nothing for a line nobody read. */
export function withReadings(items: readonly MenuItem[], likeOf: (item: MenuItem) => readonly Drink[]): MenuItem[] {
  return items.map((item) => {
    const read = item.drink ? [] : likeOf(item);
    if (read.length === 0) return item;
    const house = placeHouse(item, read);
    return { ...item, house, ...(item.nonAlcoholic ? {} : { relative: read[0] }) };
  });
}

type Named = Pick<MenuItem, 'label' | 'printed' | 'nonAlcoholic'>;
/** The same menu line, however it was placed since: a line has one name as printed, with alcohol or without. */
export const sameLine = (a: Named, b: Named): boolean =>
  baseName(a.label) === baseName(b.label) && nameKey(a.printed, a.label) === nameKey(b.printed, b.label) && !!a.nonAlcoholic === !!b.nonAlcoholic;
