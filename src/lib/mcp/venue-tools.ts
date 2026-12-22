import { compass, mcp, publicMap } from '../copy';
import type { Drink } from '../drinks/data';
import { menuHandoffHref, readMenuHandoff } from '../map/map-url';
import { addMenuLines, publishedMenuLines, rankPlacedMenu, type MenuItem } from '../drinks/menu-rank';
import { MAX_LIKE, withReadings } from '../drinks/house-drink';
import { menuCautions } from '../drinks/ingredient-match';
import { venueHref } from '../site-nav';
import { titleOf } from '../drinks/register';
import { matchDrink } from '../drinks/search';
import {
  bearing,
  palateOf,
  summarize,
  type Bearing,
  type DrinkSummary,
  type PalateSummary,
  type ToolContext,
  type ToolResult,
} from './tool-helpers';

export interface RankedItem extends DrinkSummary, Bearing {
  /** The name as it was on the menu. */
  item: string;
  /** `catalog`: a drink Cotidal knows. `estimate`: this bar's own, placed by `placedBy`, held to less. */
  placement: 'catalog' | 'estimate';
  placedBy?: string;
  nonAlcoholic?: true;
  /** A flavour they avoid, not an allergy or ingredient-safety claim. */
  caution: string | null;
}

export type MenuEntry = string | { name: string; description?: string; ingredients?: string[]; tastesLike?: string[] };

/** A line with nothing to place it by, and so no rank: what it needs is said, for the assistant to ask again. */
export interface UnplacedItem {
  item: string;
  reason: string;
  caution?: string;
}

interface MenuRanking {
  palate: PalateSummary;
  ranked: RankedItem[];
  recommendation: string;
  unplaced: UnplacedItem[];
  mapUrl: string;
  /** False when the link carries only the supported prefix, or some text was cut. */
  handoffComplete: boolean;
}

function menuLine(raw: MenuEntry): string {
  if (typeof raw === 'string') return raw.trim();
  const oneLine = (v: string) => v.replace(/\s+/g, ' ').trim();
  const description = [raw.description ?? '', ...(raw.ingredients ?? [])].map(oneLine).filter(Boolean).join(', ');
  return description ? `${oneLine(raw.name)} — ${description}` : oneLine(raw.name);
}

export async function rankMenu(
  input: string,
  items: MenuEntry[],
  ctx: ToolContext,
  bar?: string
): Promise<ToolResult<MenuRanking>> {
  const found = await palateOf(input, ctx);
  if (!found.ok) return found;
  const person = found.data;
  const names = new Map<string, string>();
  const tastesLike = new Map<string, Drink[]>();
  const lines = items.flatMap((entry) => {
    const line = menuLine(entry);
    const rows = line.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
    const like = typeof entry === 'string' ? [] : (entry.tastesLike ?? []).flatMap((name) => matchDrink(name) ?? []).slice(0, MAX_LIKE);
    for (const row of rows) {
      if (names.has(row)) continue;
      names.set(row, typeof entry === 'string' ? row : entry.name.trim());
      tastesLike.set(row, like);
    }
    return rows;
  });
  const itemName = (item: MenuItem) => names.get(item.source ?? '') ?? item.label;
  // The assistant asking can read a line as well as any model we would call: it says what a drink tastes like, and we place it.
  const menu = withReadings(addMenuLines([], lines.join('\n'), ctx.register), (item) => tastesLike.get(item.source ?? '') ?? []);
  const cautionFor = (keys: ReturnType<typeof menuCautions>) => keys.length ? mcp.avoids(keys.map((key) => mcp.flavours[key])) : null;
  const ranked: RankedItem[] = rankPlacedMenu(menu, person.point, person.menuLogs, null, person.terrain, person.point.aversions)
    .map(({ item, drink, cautions, evidence, rated }) => ({
      item: itemName(item),
      ...summarize(drink, ctx),
      ...bearing(person, drink, ctx),
      reason: publicMap.reason(evidence.map((e) => ({ name: titleOf(ctx.register, e.drink.name), hedonic: e.hedonic, source: e.source })), rated),
      ...(drink.estimate
        ? { placement: 'estimate' as const, placedBy: compass.atMenu.placedBy[drink.estimate.from](drink.estimate.like.map((d) => titleOf(ctx.register, d.name))) }
        : { placement: 'catalog' as const }),
      ...(item.nonAlcoholic ? { nonAlcoholic: true as const } : {}),
      caution: cautionFor(cautions),
    }));
  const unplaced = (item: MenuItem): UnplacedItem => {
    const flavours = menuCautions(item, person.point.aversions).map((key) => mcp.flavours[key]);
    const caution = flavours.length ? mcp.menuMayAvoid(flavours) : null;
    return {
      item: itemName(item),
      reason: mcp.unplaced,
      ...(caution ? { caution } : {}),
    };
  };
  const mapUrl = menuHandoffHref(ctx.origin, lines, bar);
  const handoff = readMenuHandoff(new URL(mapUrl).searchParams);
  return {
    ok: true,
    data: {
      palate: person.summary,
      ranked,
      recommendation: ranked[0] ? mcp.menuRecommendation(ranked[0].name, [ranked[0].reason, ranked[0].placedBy].filter(Boolean).join(', '), ranked[0].caution) : mcp.menuNoPick,
      unplaced: menu.filter((item) => !item.drink && !item.house).map(unplaced),
      mapUrl,
      handoffComplete: handoff?.items.length === lines.length && lines.every((line, i) => line === handoff.items[i]),
    },
  };
}

/**
 * Read a claimed bar's live `app.cotidal.venue` + `app.cotidal.menu` by handle.
 * When `drinker` is supplied (or on `/mcp/me` for the signed-in member), ranks
 * the bar's menu against their palate automatically.
 */
export async function getBarMenu(
  bar: string,
  drinker: string | undefined,
  ctx: ToolContext
): Promise<
  ToolResult<{
    venue: {
      name: string;
      handle: string | null;
      did: string;
      description: string | null;
      website: string | null;
      url: string;
    };
    menuTitle: string | null;
    publishedAt: string | null;
    items: { name: string; description: string | null; placed: DrinkSummary | null }[];
    ranking?: MenuRanking;
  }>
> {
  if (!ctx.readVenue) return { ok: false, message: mcp.unavailable(bar) };
  const res = await ctx.readVenue(bar);
  switch (res.status) {
    case 'invalid':
      return { ok: false, message: mcp.invalid(bar) };
    case 'not-found':
      return { ok: false, message: mcp.notFound(bar) };
    case 'unavailable':
      return { ok: false, message: mcp.unavailable(res.actor?.handle ?? res.actor?.did ?? bar) };
    case 'no-venue':
      return { ok: false, message: `${res.actor.handle ?? res.actor.did} has not published a venue record yet.` };
  }

  const { actor, venue } = res;
  const flatItems = (venue.menu?.sections ?? []).flatMap((s) => s.items);
  const items = flatItems.map((i) => ({
    name: i.name,
    description: i.description,
    placed: i.placed ? summarize(i.placed, ctx) : null,
  }));

  let ranking: MenuRanking | undefined;
  if (drinker && flatItems.length > 0) {
    const ranked = await rankMenu(drinker, publishedMenuLines(venue.menu?.sections ?? []), ctx, venue.name);
    if (ranked.ok) ranking = ranked.data;
  }

  return {
    ok: true,
    data: {
      venue: {
        name: venue.name,
        handle: actor.handle,
        did: actor.did,
        description: venue.description,
        website: venue.website,
        url: new URL(venueHref(actor), ctx.origin).toString(),
      },
      menuTitle: venue.menu?.title ?? null,
      publishedAt: venue.menu?.publishedAt ?? null,
      items,
      ...(ranking ? { ranking } : {}),
    },
  };
}
