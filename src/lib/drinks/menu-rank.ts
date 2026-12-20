import { drinkDatabase, type Drink, type User } from '@/lib/drinks/data';
import { baseName, drinkOf, matchDrink } from '@/lib/drinks/search';
import {
  extractMenuPrice,
  menuCautions,
  isNonAlcoholic,
  parseSectionHeader,
  placeDirectional,
  splitMenuLine,
  suggestClosestDrink,
  type DirectionalPlacement,
} from '@/lib/drinks/ingredient-match';
import { byRelevance, DISLIKED_AT, relevanceOf, type MinimalDrinkLog, type Relevance } from '@/lib/palate/scoring';
import { buildTerrain, type Terrain, type TerrainStart } from '@/lib/palate/terrain';
import { titleOf, type Register } from '@/lib/drinks/register';
import type { PourRecord } from '@/lib/atproto/records';
import type { Aversions } from '@/lib/palate/taste-reading';

/**
 * A menu someone typed or pasted, and the order to have it in. Used by
 * Compass's bar view (a bar's menu, or a menu with no bar); the ranking is
 * the one Compass's own list uses (`relevanceOf`), plus the
 * bar when it is named.
 */

export interface MenuItem {
  /** As typed, or the register's title when it was picked from the map. */
  label: string;
  /** As printed or pasted, before alias/price normalization. */
  source?: string;
  /** Optional ingredient description parsed from a pasted menu line. */
  description?: string;
  /** Optional menu section header (`Les Martinis`, `Non-Alcoholic`, etc.). */
  section?: string;
  /** Optional menu price (`$18`) when present on the source line. */
  price?: string;
  /** True when the line or its section indicates a non-alcoholic / zero-proof drink. */
  nonAlcoholic?: boolean;
  drink: Drink | null;
  /** Directional placement from listed ingredients when `drink` is null. */
  directional?: DirectionalPlacement | null;
  /** Closest structural classic when `drink` is null and ingredients give a clear signal. */
  relative?: Drink | null;
}

/** The drink on the map a menu line names: by name or alias (`matchDrink`), or by register title. */
export function placeDrink(label: string, register: Register): Drink | null {
  const want = baseName(label);
  if (!want) return null;
  return matchDrink(label) ?? drinkDatabase.find((d) => baseName(register[d.name]?.title ?? '') === want) ?? null;
}

/** The list with one more line on it: a repeat of a line already there changes nothing. */
export function addMenuLine(
  items: MenuItem[],
  entry: string,
  register: Register,
  section?: string
): MenuItem[] {
  const price = extractMenuPrice(entry);
  const { name, description } = splitMenuLine(entry);
  if (!name) return items;
  const text = description ? `${name} ${description}` : name;
  const nonAlcoholic = isNonAlcoholic(text, section);
  const drink = nonAlcoholic ? null : placeDrink(name, register);
  const shown = drink ? titleOf(register, drink.name) : name;
  if (items.some((i) => baseName(i.label) === baseName(shown) && !!i.nonAlcoholic === nonAlcoholic)) return items;
  const directional = !drink && description ? placeDirectional(text, undefined, { section, name }) : null;
  const relative =
    !drink && !nonAlcoholic
      ? (directional?.closestClassic ?? suggestClosestDrink(text, undefined, { section, nonAlcoholic, name }))
      : null;
  return [
    ...items,
    {
      label: shown,
      source: entry.trim(),
      ...(description ? { description } : {}),
      ...(section ? { section } : {}),
      ...(price ? { price } : {}),
      ...(nonAlcoholic ? { nonAlcoholic: true } : {}),
      drink,
      ...(directional ? { directional } : {}),
      ...(relative ? { relative } : {}),
    },
  ];
}

/** Add a multi-line pasted menu block, one drink per line (tracking section headers). */
export function addMenuLines(items: MenuItem[], block: string, register: Register): MenuItem[] {
  let next = items;
  let currentSection: string | undefined;
  for (const raw of block.split(/\r?\n/)) {
    const header = parseSectionHeader(raw);
    if (header) {
      currentSection = header;
      continue;
    }
    next = addMenuLine(next, raw, register, currentSection);
  }
  return next;
}

/** Keep the section names when a bar's published menu opens in the app or the assistant. */
export function publishedMenuLines(sections: readonly {
  name?: string | null;
  items: readonly { name: string; description: string | null }[];
}[]): string[] {
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  return sections.flatMap((section) => [
    `## ${flat(section.name ?? '') || 'Menu'}`,
    ...section.items.map(({ name, description }) => description ? `${flat(name)} — ${flat(description)}` : flat(name)),
  ]);
}

/** Keep section boundaries across a quiz or return visit. */
export function capturedMenuLines(items: readonly MenuItem[]): string[] {
  let section: string | undefined;
  return items.flatMap((item) => {
    const line = item.source ?? (item.description ? `${item.label} — ${item.description}` : item.label);
    if (item.section === section) return [line];
    section = item.section;
    return [`## ${section ?? 'Menu'}`, line];
  });
}

export type ScoredDrink = Drink & Relevance;

/** Your menu: the top pick and seven more. */
export const MENU_LENGTH = 8;

export type { TerrainStart } from '@/lib/palate/terrain';

/** With no quiz to read, your point stands in for where the questions put you. */
const startFrom = (you: { x: number; y: number; variance?: { x: number; y: number } }): TerrainStart => ({
  x: you.x,
  y: you.y,
  ...(you.variance ? { variance: you.variance } : {}),
});

/**
 * Every drink still on offer to you, highest on your terrain first
 * (`relevanceOf`): your aversions taken off, and a drink you rated 3 or
 * lower last time taken off with them. The one ranking, so Compass's list
 * and the chart it fills in cannot disagree. No venue here: the venue term is
 * for a bar's menu (`rankMenu`), which knows the bar.
 *
 * `start` is where the questions put you (`quizStart`); without it, your
 * point stands in for it.
 */
export function scoreDrinks(
  user: User & { variance?: { x: number; y: number } },
  vibeTags: Record<string, number> | undefined,
  history: PourRecord[],
  start: TerrainStart = startFrom(user),
  drinks: Drink[] = drinkDatabase
): ScoredDrink[] {
  const dislikesSmoke = user.filters.includes('noSmoke');
  const dislikesBitter = user.filters.includes('noBitter');
  const dislikesAnise = user.filters.includes('noAnise');

  const logs = pourLogs(history);
  const terrain = buildTerrain(start, history, drinks);

  return drinks
    .filter((d) => !(dislikesSmoke && d.hasSmoke) && !(dislikesBitter && d.isBitter) && !(dislikesAnise && d.hasAnise))
    .filter((drink) => {
      const latest = logs
        .filter((log) => log.drinkName.toLowerCase() === drink.name.toLowerCase())
        .sort((a, b) => a.createdAt && b.createdAt ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() : 0)[0];
      return !(latest && latest.hedonicScale <= DISLIKED_AT);
    })
    .map((drink) => ({
      ...drink,
      ...relevanceOf(
        { x: user.x, y: user.y, vibeTags: vibeTags || null, tolerances: user.tolerances ?? null },
        drink,
        logs,
        null,
        terrain
      ),
    }))
    .sort(byRelevance);
}

/** Pours as the scorer reads them: what was rated, where, and when. */
export function pourLogs(pours: PourRecord[]): MinimalDrinkLog[] {
  return pours.map((p) => ({
    // The catalog's name for the drink the pour means, by slug then name: the scorer
    // compares names, and a pour saved as typed ("margarita") is the Margarita.
    drinkName: drinkOf(p.drink)?.name ?? p.drink.name,
    location: p.isHomePour ? 'Home Pour' : p.venue?.entity?.name,
    hedonicScale: p.rating.hedonic,
    createdAt: p.createdAt,
  }));
}

export interface RankedDrink extends Relevance {
  drink: Drink;
  item: MenuItem;
  cautions: (keyof Aversions)[];
}

type MenuTaste = Parameters<typeof relevanceOf>[0] & {
  variance?: { x: number; y: number };
  dislikesSmoke?: boolean;
  dislikesAnise?: boolean;
  dislikesBitter?: boolean;
};

/** The browser and public tools sort catalog matches the same way. Estimates never get a rank. */
export function rankPlacedMenu(
  items: readonly MenuItem[],
  you: MenuTaste,
  logs: MinimalDrinkLog[],
  where: string | null,
  terrain: Terrain,
  aversions: Aversions,
): RankedDrink[] {
  return items.flatMap((item) => {
    if (!item.drink) return [];
    return [{ item, drink: item.drink, cautions: menuCautions(item, aversions), ...relevanceOf(you, item.drink, logs, where, terrain) }];
  }).sort((a, b) => Number(!!a.cautions.length) - Number(!!b.cautions.length) || byRelevance(a, b));
}

/** The website can use local details (including the venue of a past pour) when available. */
export function rankMenu(
  items: MenuItem[],
  you: MenuTaste,
  pours: PourRecord[],
  where: string | null,
  start: TerrainStart = startFrom(you),
): RankedDrink[] {
  return rankPlacedMenu(items, you, pourLogs(pours), where, buildTerrain(start, pours), {
    smoke: you.dislikesSmoke ?? false, bitter: you.dislikesBitter ?? false, anise: you.dislikesAnise ?? false,
  });
}
