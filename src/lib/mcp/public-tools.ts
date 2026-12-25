import { loggedName } from '@/lib/drinks/producers';
import { drinkDatabase, type Drink } from '../drinks/data';
import { TOP } from '../palate/overlap';
import { compareWith } from '../palate/compare';
import { mcp, publicMap } from '../copy';
import { menuOf } from '../palate/taste-reading';
import { rankForTable, widestContrastPair, type TableMember } from '../palate/overlays';
import { cleanDraft, draftPath, type PourDraft } from '../pours/pour-draft';
import { knownPath } from '../pours/known-draft';
import { emptyAsk, fitsAsk, type Ask } from '../drinks/ask';
import { aliasFor, foundAs, matchDrink, normalizeName } from '../drinks/search';
import {
  bearing,
  clashes,
  palateOf,
  summarize,
  type Bearing,
  type DrinkSummary,
  type PalateSummary,
  type Person,
  type ToolContext,
  type ToolResult,
} from './tool-helpers';

export async function getPalate(
  input: string,
  ctx: ToolContext
): Promise<ToolResult<PalateSummary & { menu: (DrinkSummary & Bearing)[] }>> {
  const found = await palateOf(input, ctx);
  if (!found.ok) return found;
  const p = found.data;
  const menu = menuOf(p.terrain, p.point.aversions, p.rated, 3).map((d) => ({ ...summarize(d, ctx), ...bearing(p, d, ctx) }));
  return { ok: true, data: { ...p.summary, menu } };
}

/** What the person asked for, as an assistant fills it in: an `Ask`, with drinks by name. */
export type Wants = Partial<Pick<Ask, 'wine' | 'sweetness' | 'weight' | 'has' | 'hasNot' | 'with' | 'without'>> & { like?: string[] };

export async function recommendDrinks(
  input: string,
  options: { count?: number; type?: Drink['type']; wants?: Wants },
  ctx: ToolContext
): Promise<ToolResult<{ palate: PalateSummary; drinks: (DrinkSummary & Bearing)[] }>> {
  const found = await palateOf(input, ctx);
  if (!found.ok) return found;
  const p = found.data;
  const { like = [], ...wants } = options.wants ?? {};
  const unknown = like.find((name) => !matchDrink(name));
  if (unknown !== undefined) return { ok: false, message: mcp.noDrinkFound(unknown) };
  const ask: Ask = { ...emptyAsk, ...wants, like: like.flatMap((name) => matchDrink(name) ?? []), types: options.type ? [options.type] : [], anything: true };
  const pool = fitsAsk(ask, drinkDatabase.map((drink) => ({ drink })), ctx.register).map((c) => c.drink);
  const drinks = menuOf(p.terrain, p.point.aversions, p.rated, options.count ?? 5, pool).map((d) => ({
    ...summarize(d, ctx),
    ...bearing(p, d, ctx),
  }));
  return { ok: true, data: { palate: p.summary, drinks } };
}

export async function comparePalates(
  first: string,
  second: string,
  ctx: ToolContext
): Promise<
  ToolResult<{
    first: PalateSummary;
    second: PalateSummary;
    /** How many of the first's top ten are in the second's (`compareTerrains`). */
    inCommon: number;
    /** How far the second's highest hill lies from the first's nearest, and which way (`compareWith`), as `/p` says it. */
    distance: number;
    way: string;
    description: string;
    firstWouldOrder: DrinkSummary | null;
    secondWouldOrder: DrinkSummary | null;
    shared: DrinkSummary | null;
  }>
> {
  const [a, b] = await Promise.all([palateOf(first, ctx), palateOf(second, ctx)]);
  if (!a.ok) return a;
  if (!b.ok) return b;
  const side = (p: typeof a.data) => ({ terrain: p.terrain, aversions: p.point.aversions, point: { x: p.point.x, y: p.point.y } });
  const c = compareWith(side(a.data), { kind: 'person', side: side(b.data) });
  const overlap = c.overlap!;
  const maybe = (d: Drink | null) => (d ? summarize(d, ctx) : null);
  return {
    ok: true,
    data: {
      first: a.data.summary,
      second: b.data.summary,
      inCommon: overlap.inCommon,
      distance: c.distance,
      way: c.words,
      description: publicMap.inCommon(overlap.inCommon, TOP),
      firstWouldOrder: maybe(overlap.firstOnly),
      secondWouldOrder: maybe(overlap.secondOnly),
      shared: maybe(overlap.shared),
    },
  };
}

export type GroupDrink = DrinkSummary;

/**
 * Shared recommendations for a table of 2–8 people, delegating to the
 * centralized `rankForTable` / `widestContrastPair` rules in `palate/overlays.ts`.
 */
export async function recommendForGroup(
  handles: string[],
  options: { count?: number; type?: Drink['type'] },
  ctx: ToolContext
): Promise<
  ToolResult<{
    people: PalateSummary[];
    drinks: GroupDrink[];
    widestContrast: { first: string; second: string; inCommon: number; description: string } | null;
  }>
> {
  const unique = [...new Set(handles.map((h) => h.trim()).filter(Boolean))];
  if (unique.length < 2) return { ok: false, message: mcp.needGroup };

  const results = await Promise.all(unique.map((h) => palateOf(h, ctx)));
  const resolved: Person[] = [];
  for (const r of results) {
    if (!r.ok) return r;
    resolved.push(r.data);
  }

  const members: TableMember[] = resolved.map((p) => ({
    id: p.summary.did,
    label: p.summary.handle ?? p.summary.did,
    terrain: p.terrain,
    aversions: p.point.aversions,
    rated: p.rated,
  }));

  const pool = options.type ? drinkDatabase.filter((d) => d.type === options.type) : drinkDatabase;
  const count = Math.min(Math.max(options.count ?? 5, 1), 15);
  const drinks: GroupDrink[] = rankForTable(members, pool, count).map((drink) => summarize(drink, ctx));
  const contrast = widestContrastPair(members);

  return {
    ok: true,
    data: {
      people: resolved.map((r) => r.summary),
      drinks,
      widestContrast: contrast
        ? { ...contrast, description: publicMap.inCommon(contrast.inCommon, TOP) }
        : null,
    },
  };
}

export interface DrinkDetail extends DrinkSummary {
  hasSmoke: boolean;
  isBitter: boolean;
  hasAnise: boolean;
  tags: Drink['tags'];
  /** Required ingredients from the register, when written up. */
  build: string | null;
  /**
   * How far it sits from the person asked about, and which way, when a handle
   * was given.
   */
  fromThem?: Bearing & { handle: string | null; avoided: string[] };
}

export async function getDrink(name: string, ctx: ToolContext, from?: string): Promise<ToolResult<DrinkDetail>> {
  const drink = matchDrink(name);
  if (!drink) return { ok: false, message: mcp.noDrinkFound(name) };
  const entry = ctx.register[drink.name];
  const detail: DrinkDetail = {
    ...summarize(drink, ctx),
    hasSmoke: drink.hasSmoke,
    isBitter: drink.isBitter,
    hasAnise: drink.hasAnise,
    tags: drink.tags,
    build: entry?.build ?? null,
  };
  if (!from) return { ok: true, data: detail };
  const found = await palateOf(from, ctx);
  if (!found.ok) return found;
  const p = found.data;
  return {
    ok: true,
    data: { ...detail, fromThem: { handle: p.summary.handle, ...bearing(p, drink, ctx), avoided: clashes(drink, p.point.aversions) } },
  };
}

/** The drinks a query could mean: the one it names, then every one whose name holds it or whose alias it begins. */
function drinksNamed(query: string, limit: number): Drink[] {
  const wanted = normalizeName(query);
  const exact = matchDrink(query);
  const hits = wanted
    ? drinkDatabase.filter((d) => d !== exact && (normalizeName(d.name).includes(wanted) || aliasFor(query, d) !== null))
    : [];
  return [...(exact ? [exact] : []), ...hits.sort((a, b) => a.name.localeCompare(b.name))].slice(0, limit);
}

export function searchDrinks(query: string, ctx: ToolContext, limit = 10): ToolResult<{ drinks: (DrinkSummary & { foundAs?: string })[] }> {
  const drinks = drinksNamed(query, limit).map((d) => {
    const alias = foundAs(query, d, d.name);
    return { ...summarize(d, ctx), ...(alias ? { foundAs: alias } : {}) };
  });
  if (drinks.length === 0) return { ok: false, message: mcp.noMatches(query) };
  return { ok: true, data: { drinks } };
}

export interface DraftResult {
  /** Opens the pour form with the draft in it. */
  url: string;
  draft: PourDraft;
  /** Whether the drink is on the map, and so can move the coordinate. */
  onMap: boolean;
  message: string;
}

/**
 * A pour for the person to confirm in Cotidal: a link, never a write.
 */
export function draftPour(
  input: { drink: string; atHome?: boolean; bar?: string; whatWasOff?: string[]; notes?: string[]; note?: string },
  ctx: ToolContext
): ToolResult<DraftResult> {
  const onMap = matchDrink(input.drink);
  const draft = cleanDraft({
    drink: loggedName(input.drink, onMap),
    atHome: input.atHome,
    bar: input.bar,
    deviations: input.whatWasOff,
    cata: input.notes,
    note: input.note,
  });
  if (!draft) return { ok: false, message: mcp.noDrink };
  return {
    ok: true,
    data: {
      url: new URL(draftPath(draft), ctx.origin).toString(),
      draft,
      onMap: !!onMap,
      message: mcp.draftReady,
    },
  };
}

export interface KnownDraftResult {
  /** Opens Drinks you already know, listing these. */
  url: string;
  /** The drinks in the link, as the map names them. */
  drinks: string[];
  /** What they named that the map does not have, and the names on it that come near, to ask about: never put in for them. */
  notOnMap: { said: string; closest: string[] }[];
  message: string;
}

/**
 * Drinks someone says they know, for them to score from memory in Cotidal: a
 * link, never a write. One not on the map is left out, since a memory of it
 * would put nothing anywhere.
 */
export function draftKnownDrinks(said: readonly string[], ctx: ToolContext): ToolResult<KnownDraftResult> {
  const found = said.map((name) => ({ name, drink: matchDrink(name) }));
  const drinks = [...new Set(found.flatMap((f) => f.drink ?? []))];
  if (drinks.length === 0) return { ok: false, message: mcp.noKnownOnMap([...said]) };
  const notOnMap = found
    .filter((f) => !f.drink)
    // "IPAs": a plural names no drink, but says which to ask about.
    .map((f) => ({ said: f.name, closest: drinksNamed(f.name.replace(/s$/i, ''), 5).map((d) => d.name) }));
  return {
    ok: true,
    data: {
      url: new URL(knownPath(drinks), ctx.origin).toString(),
      drinks: drinks.map((d) => d.name),
      notOnMap,
      message: notOnMap.length > 0 ? `${mcp.knownReady} ${mcp.knownLeftOut}` : mcp.knownReady,
    },
  };
}
