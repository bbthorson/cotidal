import { explore } from '../copy';
import { drinkDatabase, type PlacedDrink } from '../drinks/data';
import type { DrinkRating } from '../palate/ratings';
import { drawnDrinks } from './drawn';
import { PLANE_EDGE, placeLabels, planePercent, type Box, type LabelWant } from './map-draw';

/**
 * The marks on the map, as plain functions: which drinks one view draws and
 * where, which of them are named, and which one a tap finds. `PalateMap.tsx`
 * draws what these answer; they are tested in `tests/unit/map-marks.test.ts`.
 */

/** A drink numbered on the map. */
export interface MapPin {
  drink: PlacedDrink;
  rank: number;
  lead?: boolean;
}

/** A square around a mark, `r` pixels each way. */
const around = (m: MapMark, r: number, side: number): Box => {
  const p = planePercent(m.x, m.y);
  const cx = (p.left / 100) * side;
  const cy = (p.top / 100) * side;
  return { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
};

/** The marks a name should not cover. */
const dotsOf = (marks: readonly MapMark[], side: number): Box[] =>
  marks.map((m) => around(m, m.rank !== undefined ? 10 : 4, side));

/** Where Rich, Crisp, Sweet and Savory are written. */
const axisWordBoxes = (side: number): Box[] => [
  { x0: 0, y0: side / 2 - 20, x1: 44, y1: side / 2 },
  { x0: side - 50, y0: side / 2 - 20, x1: side, y1: side / 2 },
  { x0: side / 2, y0: 0, x1: side / 2 + 56, y1: 20 },
  { x0: side / 2, y0: side - 20, x1: side / 2 + 64, y1: side },
];

export interface MapMark {
  drink: PlacedDrink;
  x: number;
  y: number;
  rank: number | undefined;
  /** The best match on a ranked menu. */
  lead: boolean;
  /** Your rating of it, and whether it was poured or remembered. */
  rated: DrinkRating | undefined;
}

/** Every drink where it is drawn, a bar's own pins with the library's: at its coordinate, or fanned out where a bar's pins share one. */
export function placeMarks(pins: readonly MapPin[] | null, ratings: ReadonlyMap<string, DrinkRating> | undefined, side: number): MapMark[] {
  const seen = new Map<string, number>();
  const pinned = new Map(pins?.map((p) => [p.drink.name, p]) ?? []);
  const own = pins?.flatMap((p) => (p.drink.estimate ? [p.drink] : [])) ?? [];
  return [...drinkDatabase, ...own].map((d: PlacedDrink) => {
    const { rank, lead = false } = pinned.get(d.name) ?? {};
    // Pins sharing a coordinate fan out, so each number can be read: 13px, as a share of the plane.
    let { x, y } = d;
    if (rank !== undefined) {
      const key = `${d.x},${d.y}`;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      if (n) {
        const reach = (13 / side) * 2 * PLANE_EDGE;
        x += Math.cos(n * 2.1) * reach;
        y -= Math.sin(n * 2.1) * reach;
      }
    }
    return { drink: d, x, y, rank, lead, rated: ratings?.get(d.name) };
  });
}

export interface LabelView {
  /** The pins that are all the map draws; their numbers and the open drink are all it names. */
  only: readonly MapPin[] | null;
  selected: string | null;
  hover: string | null;
  named: readonly string[] | undefined;
  name: (drinkName: string) => string;
  measure: (text: string) => number;
  side: number;
}

export type MapLabel = ReturnType<typeof placeMapLabels>[number];

/**
 * Which drinks are named, by what matters: the open drink, the numbered ones, your
 * pours, then any drink named only to show what is near, which gives way to
 * the axis words and the other drinks' marks.
 */
export function placeMapLabels(marks: readonly MapMark[], { only, selected, hover, named, name, measure, side }: LabelView) {
  const px = (v: number) => ((v + PLANE_EDGE) / (2 * PLANE_EDGE)) * side;
  const py = (v: number) => ((PLANE_EDGE - v) / (2 * PLANE_EDGE)) * side;
  const extra = new Set(named ?? []);
  const wants: LabelWant[] = [];
  const texts = new Map<string, string>();
  for (const m of marks) {
    const isSel = m.drink.name === selected || m.drink.name === hover;
    if (only && m.rank === undefined && !isSel) continue;
    const text = m.rated && m.rank === undefined ? explore.ratedMark(name(m.drink.name), m.rated.hedonic) : name(m.drink.name);
    const priority = isSel
      ? 1000
      : m.rank !== undefined
        ? 500 - m.rank
        : m.rated
          ? 100 + m.rated.hedonic
          : extra.has(m.drink.name)
            ? 50
            : 0;
    if (priority <= 0) continue;
    texts.set(m.drink.name, text);
    wants.push({
      id: m.drink.name,
      x: px(m.x),
      y: py(m.y),
      width: measure(text),
      height: 16,
      offset: m.rank !== undefined ? 14 : 8,
      priority,
      // Numbered over the other drinks, a name gives way to them, but the first keeps its own.
      yields: priority < 100 || (!only && !isSel && m.rank !== undefined && !m.lead),
    });
  }
  const words = axisWordBoxes(side);
  const dots = dotsOf(marks, side);
  const numbers = dotsOf(marks.filter((m) => m.rank !== undefined), side);
  // A menu's pins are read by their numbers, so no name covers one; the list has every name.
  return placeLabels(wants, { x0: 0, y0: 0, x1: side, y1: side }, numbers, [...words, ...dots]).map((p) => {
    const m = marks.find((k) => k.drink.name === p.id)!;
    return {
      ...p,
      mark: m,
      offset: m.rank !== undefined ? 14 : 8,
      text: texts.get(p.id)!,
      rated: m.rank === undefined ? m.rated?.source : undefined,
      pinned: m.rank !== undefined,
      first: m.lead,
    };
  });
}

/**
 * The marks one view draws, in the order it draws them. The library is larger
 * than the map can show, so a view draws its own drinks (`drawnDrinks`), and
 * the numbered ones last, so no other drink's ring covers a number.
 */
export function viewMarks({
  pins,
  only,
  focus,
  named,
  selected,
  hover,
  ratings,
  side,
}: Pick<LabelView, 'only' | 'selected' | 'hover' | 'named' | 'side'> & {
  pins: readonly MapPin[] | null;
  focus: ReadonlySet<string> | null;
  ratings: ReadonlyMap<string, DrinkRating> | undefined;
}): MapMark[] {
  const drawn = drawnDrinks({
    pins: only?.map((p) => p.drink.name) ?? null,
    focus,
    also: only ? [selected, hover] : [selected, hover, ...(named ?? []), ...(pins?.map((p) => p.drink.name) ?? []), ...(ratings?.keys() ?? [])],
  });
  const marks = placeMarks(pins, ratings, side).filter((m) => drawn.has(m.drink.name));
  return [...marks.filter((m) => m.rank === undefined), ...marks.filter((m) => m.rank !== undefined)];
}

/** How far from a mark a tap still finds it, in pixels: a finger's 44 across. The nearest wins. */
const TAP_REACH = 22;

/** The drink a tap finds, `px` and `py` pixels into a plane `side` pixels wide. */
export function markAt(marks: readonly MapMark[], px: number, py: number, side: number): string | null {
  const toPx = side / (2 * PLANE_EDGE);
  let best: string | null = null;
  let bestD = TAP_REACH;
  for (const m of marks) {
    const d = Math.hypot((m.x + PLANE_EDGE) * toPx - px, (PLANE_EDGE - m.y) * toPx - py);
    if (d < bestD) {
      best = m.drink.name;
      bestD = d;
    }
  }
  return best;
}
