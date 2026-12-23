import { addMenuLine, addMenuLines, type MenuItem, type PlacedLine } from '@/lib/drinks/menu-rank';
import { normalizeName } from '@/lib/drinks/search';
import { osmPlaceHref } from '@/lib/drinks/osm';
import { isBarsLine, type Venue } from '@/lib/drinks/open-bar';
import type { PlacedDrink } from '@/lib/drinks/data';
import { titleOf, type Register } from '@/lib/drinks/register';
import { quadrantFor } from '@/lib/map/coordinates';
import { filterDrinksByType, rankForTable, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import type { Leaning } from '@/lib/palate/terrain';
import { chart, compass, explore, mcp, overlays as overlayCopy, taste } from '@/lib/copy';

/** One line of an open bar's menu, as the card draws it. */
export interface MenuRow {
  item: MenuItem;
  title: string;
  /** What the menu says is in it. */
  about: string | null;
  price: string | null;
  /** A short word on it, when there is one: what put it there, what it has that you avoid, or that it has no place. */
  note: string | null;
  /** Where the map has it; null for a line we can't place, which has no number and doesn't open. */
  place: {
    drink: PlacedDrink;
    /** Its number, here and on its pin. */
    rank: number;
    /** The best match, wherever the order puts it. */
    lead: boolean;
    /** Said when it is open: why it stands here, and that its spot is a guess when it is one. */
    answer: string;
    /** It has a card of its own (a drink of the library's). */
    hasCard: boolean;
  } | null;
  /** Whoever is reading typed it, so they can take it off; the bar's own lines stay. */
  removable: boolean;
}

/** How an open menu is ordered: by taste (as printed with none), or along one axis of the map. */
export type MenuOrder = 'match' | 'x' | 'y';

/** Which way an axis is read: from the end you lean to, or crisp first and savory first with no lean. */
const AXES = {
  x: { plus: 'crisp', minus: 'rich', first: 'crisp' },
  y: { plus: 'sweet', minus: 'savory', first: 'savory' },
} as const;

/** The two ends of an axis in the order the menu runs, and the sign that sorts it so. */
function alongAxis(axis: 'x' | 'y', lean: Leaning | null) {
  const { plus, minus, first } = AXES[axis];
  const from = lean?.[axis] ?? first;
  return from === plus ? { from: plus, to: minus, sign: -1 } : { from: minus, to: plus, sign: 1 };
}

/** A menu's drink on the map. `lead` is the best match, in terracotta. */
export interface MenuPin {
  drink: PlacedDrink;
  rank: number;
  lead: boolean;
}

export interface BarView {
  /** The bar's name; null for a menu in hand that names none. */
  bar: string | null;
  /** In order of taste, yours or the table's; false is the menu's own order. */
  ranked: boolean;
  /** What the numbers mean, or why there are none; null with nothing on the menu. */
  lede: string | null;
  /** The orders to choose from, in words, and the one in use; none with fewer than two drinks to order. */
  orders: { id: MenuOrder; label: string; on: boolean }[];
  rows: MenuRow[];
  pins: MenuPin[];
  /** The drink whose row is open: the one chosen, or else the best match. */
  open: string | null;
  /** What the card's button picks: the open row's drink, or the best match with none open. Null with no taste to pick by. */
  pick: { name: string; title: string } | null;
  /** The bar put this menu up itself. */
  published: boolean;
  placeHref: string | null;
}

const sentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);

/** How a bar's own drink got its place, in words; null for one from the library. */
function placedBy(drink: PlacedDrink, register: Register): string | null {
  if (!drink.estimate) return null;
  // Two names say it: a third only makes it longer.
  return compass.atMenu.placedBy[drink.estimate.from](drink.estimate.like.slice(0, 2).map((d) => titleOf(register, d.name)));
}

/**
 * Pure view model for an open bar's menu: one list, which the card draws as
 * rows and the map as pins, so a number means the same in both. In order of
 * your taste, or the table's (`rankForTable`), or as printed with no taste to
 * read, or along one axis when asked (`order`); narrowed by the drink-type
 * chip; then the lines nothing could place.
 */
export function buildBarView({
  venue,
  bar,
  items,
  placed,
  tasted,
  ratings,
  drinkType,
  tableMembers,
  reasonFor,
  register,
  line = null,
  order = 'match',
  lean = null,
}: {
  venue: Venue;
  bar: string | null;
  items: readonly MenuItem[];
  /** The lines with a place, ranked when there is a taste to rank by (`useOpenBar`). */
  placed: readonly PlacedLine[];
  tasted: boolean;
  ratings?: ReadonlyMap<string, number>;
  drinkType?: DrinkType | null;
  tableMembers?: readonly TableMember[];
  reasonFor: (drink: PlacedDrink) => string;
  register: Register;
  /** The row last tapped, here or on the map; its name is null once shut. */
  line?: { name: string | null } | null;
  order?: MenuOrder;
  /** Which way your highest ground lies (`leanings`): said over the menu, and the end each axis starts from. */
  lean?: Leaning | null;
}): BarView {
  const group = tableMembers && tableMembers.length >= 2 ? [...tableMembers] : null;
  const ranked = tasted || !!group;
  const drinks = placed.map((p) => p.drink);
  const matched = filterDrinksByType(group ? rankForTable(group, drinks) : drinks, drinkType ?? null);
  const best = ranked ? (matched[0]?.name ?? null) : null;
  // Drinks level on the axis keep the order of the match.
  const shown = order === 'match' ? matched : [...matched].sort((a, b) => (a[order] - b[order]) * alongAxis(order, lean).sign);
  const lineOf = new Map(placed.map((p) => [p.drink.name, p]));
  const removable = (item: MenuItem) => !isBarsLine(venue, item);
  const joined = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(' · ') || null;
  const clashes = (cautions: PlacedLine['cautions']) => (cautions.length > 0 ? compass.atMenu.clashes(cautions.map((key) => mcp.flavours[key])) : null);

  const rows = shown.flatMap((drink, i): MenuRow[] => {
    const placedLine = lineOf.get(drink.name);
    if (!placedLine) return [];
    const { item, cautions } = placedLine;
    const region = quadrantFor(drink.x, drink.y).name;
    const reason = tasted && !group ? reasonFor(drink) : null;
    // "From your answers" is true of every row, so no row says it.
    const own = reason === chart.reason([]) ? null : reason;
    const aside = [item.nonAlcoholic ? compass.atMenu.zeroProof : null, group ? null : clashes(cautions)];
    const why = own ?? (reason ? compass.atMenu.quizReason(region) : compass.atMenu.sitsIn(region));
    const rating = ratings?.get(drink.name);
    const title = titleOf(register, drink.name);
    return [
      {
        item,
        title: rating === undefined ? title : explore.ratedMark(title, rating),
        about: item.description ?? null,
        price: item.price ?? null,
        note: joined([own, ...aside]),
        place: {
          drink,
          rank: i + 1,
          lead: drink.name === best,
          answer: [why, drink.estimate ? compass.atMenu.estimateNote(placedBy(drink, register) ?? '') : null]
            .filter((part) => part !== null)
            .map(sentence)
            .join(' '),
          hasCard: !drink.estimate,
        },
        removable: removable(item),
      },
    ];
  });

  // With a filter on, a line of no known type can't be said to fit it.
  const unplaced = drinkType ? [] : items.filter((item) => !item.drink && !item.house);
  for (const item of unplaced) {
    rows.push({
      item,
      title: item.label,
      about: item.description ?? null,
      price: item.price ?? null,
      note: joined([compass.atMenu.unplaced, item.relative ? compass.atMenu.nearClassic(titleOf(register, item.relative.name)) : null]),
      place: null,
      removable: removable(item),
    });
  }

  const pins = rows.flatMap(({ place }) => (place ? [{ drink: place.drink, rank: place.rank, lead: place.lead }] : []));
  const onMenu = (name: string) => pins.some((pin) => pin.drink.name === name);
  const open = line ? (line.name === null || onMenu(line.name) ? line.name : best) : best;
  const picked = rows.find(({ place }) => place?.drink.name === (open ?? best));

  return {
    bar,
    ranked,
    lede: ledeOf({ items: items.length, placed: placed.length, shown: pins.length, group: group?.length ?? 0, ranked, lean }),
    orders:
      pins.length < 2
        ? []
        : (['match', 'x', 'y'] as const).map((id) => ({
            id,
            on: id === order,
            label: id === 'match' ? compass.atMenu.orders[group ? 'table' : ranked ? 'yours' : 'printed'] : compass.atMenu.orders.along(taste.axis[alongAxis(id, lean).from], taste.axis[alongAxis(id, lean).to]),
          })),
    rows,
    pins,
    open,
    pick: picked?.place && ranked ? { name: picked.place.drink.name, title: picked.title } : null,
    published: !!venue.published,
    placeHref: venue.osmId ? osmPlaceHref(venue.osmId) : null,
  };
}

function ledeOf({ items, placed, shown, group, ranked, lean }: { items: number; placed: number; shown: number; group: number; ranked: boolean; lean: Leaning | null }): string | null {
  const copy = compass.atMenu;
  if (items === 0) return null;
  if (placed === 0) return copy.noMatches;
  if (shown === 0) return copy.noFilterMatches;
  const order = group > 0 ? overlayCopy.groupMenuNote(group) : ranked ? (lean ? `${taste.label} ${taste.phrase(lean.x, lean.y)}` : copy.rankedNote) : null;
  return order ? `${sentence(order)} ${copy.numbersNote}` : copy.numbersNote;
}

export const appendBarLine = (prev: MenuItem[], line: string, register: Register): MenuItem[] =>
  addMenuLine(prev, line, register);

export const appendBarLines = (prev: MenuItem[], text: string, register: Register): MenuItem[] =>
  addMenuLines(prev, text, register);

/** The menu's placed drinks a search finds: those the library's search found, and any line whose name or ingredients say it. */
export function menuMatching<T extends PlacedLine>(query: string, placed: readonly T[], hits: readonly { name: string }[]): T[] {
  const wanted = normalizeName(query);
  if (!wanted) return [];
  const found = new Set(hits.map((d) => d.name));
  return placed.filter((r) => found.has(r.drink.name) || normalizeName(`${r.item.label} ${r.item.description ?? ''}`).includes(wanted));
}
