import { addMenuLine, addMenuLines, lineKey, type MenuItem, type PlacedLine } from '@/lib/drinks/menu-rank';
import { menuCautions } from '@/lib/drinks/ingredient-match';
import { brandOf } from '@/lib/drinks/producers';
import { normalizeName } from '@/lib/drinks/search';
import { osmPlaceHref } from '@/lib/drinks/osm';
import { isBarsLine, isSampleBar, type Venue } from '@/lib/drinks/open-bar';
import type { PlacedDrink } from '@/lib/drinks/data';
import { titleOf, type Register } from '@/lib/drinks/register';
import { quadrantFor } from '@/lib/map/coordinates';
import { filterDrinksByType, rankForTable, type DrinkType, type TableMember } from '@/lib/palate/overlays';
import type { Side } from '@/lib/palate/compare';
import { LEAN_FROM } from '@/lib/palate/terrain';
import type { Aversions } from '@/lib/palate/taste-reading';
import { chart, compass, explore, mcp } from '@/lib/copy';
import { noteFrom } from './drink-note';
import { hasCompany, rankedForLine } from './group-view';

/** One line of an open bar's menu, as the card draws it. */
export interface MenuRow {
  item: MenuItem;
  title: string;
  /** What the menu says is in it. */
  about: string | null;
  price: string | null;
  /** A short word on it, when there is one: how it lies from your taste, what it has that you avoid, or that it has no place. Its row's one line; with none, `about` is. */
  note: string | null;
  /** Where the map has it; null for a line we can't place, which has no number and doesn't open. */
  place: {
    drink: PlacedDrink;
    /** Which line it is (`lineKey`), to open it by. */
    key: string;
    open: boolean;
    /** Its number, here and on its pin. Two names for one kind are one spot on the map, so they share it. */
    rank: number;
    /** The best match. */
    lead: boolean;
    /** Said when it is open: why it stands here, and that its spot is a guess when it is one. Empty with neither. */
    answer: string;
    /** The brand its card opens as, when it is printed as one. */
    brand: string | null;
    /** It has a card of its own (a drink of the library's). */
    hasCard: boolean;
  } | null;
  /** The drink you picked here, waiting to be rated. */
  picked: boolean;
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
  /** Whose tastes order it when not yours alone, why nothing is numbered, or what the two questions would do for it; null when none needs saying. */
  lede: string | null;
  rows: MenuRow[];
  pins: MenuPin[];
  /** The drink whose row is open, for the map; null until one is tapped. */
  open: string | null;
  /**
   * What the card's button does: rate the drink you picked here, unless
   * another's row is open; else pick the open row's drink, or the best match
   * with none open. Null with no taste to pick by.
   */
  action: { kind: 'pick' | 'rate'; name: string; title: string } | null;
  /** The best match when all there is to go on is a first guess, and what is in it that some avoid; null otherwise. */
  guess: { title: string; has: string | null } | null;
  /** The made-up bar's. */
  sample: boolean;
  /** The bar put this menu up itself. */
  published: boolean;
  placeHref: string | null;
}

const sentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);

/** From here out, an axis is said to be very much so. */
const VERY_FROM = 5;

/** How a drink tastes, by where it sits: said while a taste is a first guess, when which way it lies from that says little. */
function tastesOf({ x, y }: { x: number; y: number }): string {
  const lean = <T extends string>(v: number, low: T, high: T) => (Math.abs(v) < LEAN_FROM ? null : { word: v < 0 ? low : high, very: Math.abs(v) >= VERY_FROM });
  return compass.atMenu.guess.tastes(lean(x, 'rich', 'crisp'), lean(y, 'savory', 'sweet'));
}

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
 * chip; then the lines nothing could place.
 */
export function buildBarView({
  venue,
  bar,
  items,
  placed,
  tasted,
  ratings,
  ratedNames,
  drinkType,
  tableMembers,
  reasonFor,
  likeFor,
  register,
  line = null,
  picked = null,
  side = null,
  rough = null,
}: {
  venue: Venue;
  bar: string | null;
  items: readonly MenuItem[];
  /** The lines with a place, ranked when there is a taste to rank by (`useOpenBar`). */
  placed: readonly PlacedLine[];
  tasted: boolean;
  ratings?: ReadonlyMap<string, number>;
  /** The same, told apart by the name rated (`nameScores`). */
  ratedNames?: ReadonlyMap<string, number>;
  drinkType?: DrinkType | null;
  tableMembers?: readonly TableMember[];
  reasonFor: (drink: PlacedDrink) => string | null;
  /** The drink you liked that is nearest, by title. */
  likeFor: (drink: { x: number; y: number; name: string }) => string | null;
  register: Register;
  /** The row last tapped, here or on the map; its name is null once shut. */
  line?: { name: string | null } | null;
  /** The line picked here and not yet rated (`lineKey`). */
  picked?: string | null;
  /** Your taste, for how each drink lies from it. */
  side?: Side | null;
  /** Your taste is a first guess, or the start of one, so every drink says how it tastes and what it has. True for what it leaves unsettled. */
  rough?: Aversions | null;
}): BarView {
  const group = tableMembers && hasCompany(tableMembers) ? [...tableMembers] : null;
  const ranked = tasted || !!group;
  const linesOf = new Map<string, PlacedLine[]>();
  for (const p of placed) linesOf.set(p.drink.name, [...(linesOf.get(p.drink.name) ?? []), p]);
  // Each drink once, where its first line stands; two names for one follow one another.
  const drinks = [...linesOf.values()].map(([first]) => first.drink);
  const matched = filterDrinksByType(group ? rankForTable(group, drinks) : drinks, drinkType ?? null);
  const fromTaste = tasted && !group && side ? noteFrom(side, likeFor) : () => null;
  const lines = matched.flatMap((drink) => linesOf.get(drink.name) ?? []);
  const best = ranked ? lines[0] : undefined;
  // A tap on a pin says only the drink, and opens the first line of it.
  const find = (key: string | null | undefined) => (key ? (lines.find((l) => lineKey(l) === key) ?? lines.find((l) => l.drink.name === key)) : undefined);
  const openLine = find(line?.name);
  const pickedLine = find(picked);
  const rankOf = new Map(matched.map((drink, i) => [drink.name, i + 1]));
  const removable = (item: MenuItem) => !isBarsLine(venue, item);
  const joined = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(' · ') || null;
  const guessing = !!rough && tasted && !group;
  const flavoursOf = ({ item, cautions }: PlacedLine) => (guessing ? menuCautions(item, { smoke: true, bitter: true, anise: true }) : cautions).map((key) => mcp.flavours[key]);
  const clashes = (flavours: string[]) => (flavours.length > 0 ? compass.atMenu.clashes(flavours) : null);

  const rows = lines.map((placedLine): MenuRow => {
    const { drink, item } = placedLine;
    const region = quadrantFor(drink.x, drink.y).name;
    const key = lineKey(placedLine);
    const brand = brandOf(item.printed, item.drink);
    // Another maker's score is not said of this one, nor one of two on this menu of the other. Alone, another name is another word for it.
    const apart = !!ratedNames && (!!brand || (linesOf.get(drink.name)?.length ?? 0) > 1);
    const rating = apart ? (ratedNames.get(key) ?? ratedNames.get(drink.name)) : ratings?.get(drink.name);
    const others = rating === undefined && ratings?.has(drink.name);
    const reason = tasted && !group && !others ? reasonFor(drink) : null;
    // "From your answers" is true of every row, so no row says it.
    const own = reason === chart.reason([]) ? null : reason;
    const aside = [item.nonAlcoholic ? compass.atMenu.zeroProof : null, group ? null : clashes(flavoursOf(placedLine))];
    // Its note says how it lies from your taste; only a reader with none is told where it is instead.
    const why = own ?? (ranked ? null : compass.atMenu.sitsIn(region));
    const title = item.printed ?? titleOf(register, drink.name);
    return {
      item,
      title: rating === undefined ? title : explore.ratedMark(title, rating),
      about: item.description ?? null,
      price: item.price ?? null,
      // What you scored it, in the title, says more than where it lies.
      note: placedLine === pickedLine ? compass.atMenu.having : joined([rating !== undefined ? null : guessing ? tastesOf(drink) : fromTaste(drink), ...aside]),
      place: {
        drink,
        key,
        open: placedLine === openLine,
        rank: rankOf.get(drink.name)!,
        lead: placedLine === best,
        answer: [why, drink.estimate ? compass.atMenu.estimateNote(placedBy(drink, register) ?? '') : null]
          .filter((part) => part !== null)
          .map(sentence)
          .join(' '),
        brand,
        hasCard: !drink.estimate,
      },
      picked: placedLine === pickedLine,
      removable: removable(item),
    };
  });

  // With a filter on, a line of no known type or place can't be said to fit it.
  const unplaced = drinkType ? [] : items.filter((item) => !item.drink && !item.house);
  for (const item of unplaced) {
    rows.push({
      item,
      title: item.label,
      about: item.description ?? null,
      price: item.price ?? null,
      note: joined([compass.atMenu.unplaced, item.relative ? compass.atMenu.nearClassic(titleOf(register, item.relative.name)) : null]),
      place: null,
      picked: false,
      removable: removable(item),
    });
  }

  const pins = matched.map((drink, i) => ({ drink, rank: i + 1, lead: ranked && i === 0 }));
  const waiting = !!pickedLine && (openLine ?? pickedLine) === pickedLine;
  const acted = openLine ?? pickedLine ?? best;

  const sample = isSampleBar(venue);
  // With nothing to say of the list itself: what the two questions would make of it, or that the bar is made up.
  const { guess } = compass.atMenu;
  const offer = items.length === 0 ? null : ranked ? (sample ? guess.sampleLine : null) : sample ? guess.sampleOffer : guess.offer;

  return {
    bar,
    ranked,
    lede: ledeOf({ items: items.length, placed: placed.length, shown: pins.length, forWhom: rankedForLine(group ?? []) }) ?? offer,
    rows,
    pins,
    open: openLine?.drink.name ?? null,
    action: acted && ranked ? { kind: waiting ? 'rate' : 'pick', name: acted.item.printed ?? acted.drink.name, title: acted.item.printed ?? titleOf(register, acted.drink.name) } : null,
    guess: guessing && best ? { title: best.item.printed ?? titleOf(register, best.drink.name), has: menuCautions(best.item, rough).map((key) => mcp.flavours[key]).join(' and ') || null } : null,
    sample,
    published: !!venue.published,
    placeHref: venue.osmId ? osmPlaceHref(venue.osmId) : null,
  };
}

function ledeOf({ items, placed, shown, forWhom }: { items: number; placed: number; shown: number; forWhom: string | null }): string | null {
  if (items === 0) return null;
  if (placed === 0) return compass.atMenu.noMatches;
  if (shown === 0) return compass.atMenu.noFilterMatches;
  return forWhom;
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
  const says = (r: T) => normalizeName(`${r.item.printed ?? ''} ${r.item.label} ${r.item.description ?? ''}`).includes(wanted);
  // Words that name one line are not the other's, though both are the drink found.
  const named = new Set(placed.filter(says).map((r) => r.drink.name));
  return placed.filter((r) => says(r) || (found.has(r.drink.name) && !named.has(r.drink.name)));
}
