import { addMenuLine, addMenuLines, type MenuItem, type PlacedLine } from '@/lib/drinks/menu-rank';
import { degreesTo, normalizeName } from '@/lib/drinks/search';
import { osmPlaceHref } from '@/lib/drinks/osm';
import { isBarsLine, type Venue } from '@/lib/drinks/open-bar';
import type { PlacedDrink } from '@/lib/drinks/data';
import { titleOf, type Register } from '@/lib/drinks/register';
import { nearestIn, type Area } from '@/lib/map/area';
import { quadrantFor } from '@/lib/map/coordinates';
import { filterDrinksByType, rankForTable, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import type { Side } from '@/lib/palate/compare';
import { nearestOf } from '@/lib/palate/taste-reading';
import { peaks, type Leaning } from '@/lib/palate/terrain';
import { area as areaCopy, chart, compass, explore, mcp, overlays as overlayCopy, taste } from '@/lib/copy';

/** One line of an open bar's menu, as the card draws it. */
export interface MenuRow {
  item: MenuItem;
  title: string;
  /** What the menu says is in it. */
  about: string | null;
  price: string | null;
  /** A short word on it, when there is one: how it lies from your taste, what put it there, what it has that you avoid, or that it has no place. */
  note: string | null;
  /** Where the map has it; null for a line we can't place, which has no number and doesn't open. */
  place: {
    drink: PlacedDrink;
    /** Its number, here and on its pin. */
    rank: number;
    /** The best match. */
    lead: boolean;
    /** Said when it is open: why it stands here, and that its spot is a guess when it is one. */
    answer: string;
    /** It has a card of its own (a drink of the library's). */
    hasCard: boolean;
  } | null;
  /** Whoever is reading typed it, so they can take it off; the bar's own lines stay. */
  removable: boolean;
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
  /** There is a taste to rank by, yours or the table's; false is the menu's own order. */
  ranked: boolean;
  /** What the numbers mean, or why there are none; null with nothing on the menu. */
  lede: string | null;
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

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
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
 * read, narrowed by the drink-type
 * chip; then the lines nothing could place. With an area chosen it is what is
 * inside it, nearest first, and the best match is still the best by taste.
 */
export function buildBarView({
  venue,
  bar,
  items,
  placed,
  tasted,
  ratings,
  drinkType,
  area = null,
  tableMembers,
  reasonFor,
  register,
  line = null,
  lean = null,
  side = null,
}: {
  venue: Venue;
  bar: string | null;
  items: readonly MenuItem[];
  /** The lines with a place, ranked when there is a taste to rank by (`useOpenBar`). */
  placed: readonly PlacedLine[];
  tasted: boolean;
  ratings?: ReadonlyMap<string, number>;
  drinkType?: DrinkType | null;
  area?: Area | null;
  tableMembers?: readonly TableMember[];
  reasonFor: (drink: PlacedDrink) => string | null;
  register: Register;
  /** The row last tapped, here or on the map; its name is null once shut. */
  line?: { name: string | null } | null;
  /** Which way your highest ground lies (`leanings`): said over the menu. */
  lean?: Leaning | null;
  /** Your taste, for how each drink lies from it. */
  side?: Side | null;
}): BarView {
  const group = tableMembers && tableMembers.length >= 2 ? [...tableMembers] : null;
  const ranked = tasted || !!group;
  const drinks = placed.map((p) => p.drink);
  const matched = filterDrinksByType(group ? rankForTable(group, drinks) : drinks, drinkType ?? null);
  const inside = nearestIn(matched, area);
  const insideNames = new Set(inside.map((d) => d.name));
  const best = ranked ? (matched.find((d) => insideNames.has(d.name))?.name ?? null) : null;
  // Your hills are the same for every row, and finding them is the work.
  const hills = tasted && !group && side ? peaks(side.terrain) : null;
  const fromTaste = (drink: PlacedDrink) => (hills && side ? sentenceCase(degreesTo(nearestOf(hills, drink, side.point), drink)) : null);
  const lineOf = new Map(placed.map((p) => [p.drink.name, p]));
  const removable = (item: MenuItem) => !isBarsLine(venue, item);
  const joined = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(' · ') || null;
  const clashes = (cautions: PlacedLine['cautions']) => (cautions.length > 0 ? compass.atMenu.clashes(cautions.map((key) => mcp.flavours[key])) : null);

  const rows = inside.flatMap((drink, i): MenuRow[] => {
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
        // What you scored it says more than where it lies.
        note: joined([rating === undefined ? fromTaste(drink) : null, own, ...aside]),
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

  // With a filter on, a line of no known type or place can't be said to fit it.
  const unplaced = drinkType || area ? [] : items.filter((item) => !item.drink && !item.house);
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
    lede: ledeOf({ items: items.length, placed: placed.length, shown: pins.length, group: group?.length ?? 0, ranked, lean, near: !!area }),
    rows,
    pins,
    open,
    pick: picked?.place && ranked ? { name: picked.place.drink.name, title: picked.title } : null,
    published: !!venue.published,
    placeHref: venue.osmId ? osmPlaceHref(venue.osmId) : null,
  };
}

function ledeOf({ items, placed, shown, group, ranked, lean, near }: { items: number; placed: number; shown: number; group: number; ranked: boolean; lean: Leaning | null; near: boolean }): string | null {
  const copy = compass.atMenu;
  if (items === 0) return null;
  if (placed === 0) return copy.noMatches;
  if (shown === 0) return copy.noFilterMatches;
  const order = near ? areaCopy.menuNote : group > 0 ? overlayCopy.groupMenuNote(group) : ranked ? (lean ? taste.sentence([lean]) : copy.rankedNote) : null;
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
