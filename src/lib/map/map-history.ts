import type { DrinkTypeParam, PoursScreen } from './map-url';
import type { QuadrantId } from './coordinates';

/**
 * What the browser's Back means on the map, in one place: opening something
 * is a step, and closing it goes back that step, so Back always undoes the
 * last thing opened and never opens it again. `useMapHistory` applies it.
 */

/** Everything open on the map screen that Back can close. */
export interface OpenView {
  /** A drink's slug. */
  drink: string | null;
  /** The brand that drink was opened as (`brandSlug`). */
  brand: string | null;
  region: QuadrantId | null;
  pours: PoursScreen | null;
  /** The bar open, by name in lower case; empty for a menu in hand that names none. */
  bar: string | null;
  known: boolean;
  /** Rating, or what the rating just did. */
  rate: boolean;
  /** The list of places. */
  places: boolean;
  type: DrinkTypeParam | null;
  /** Who else is on the map, as the address names them. */
  people: readonly string[];
}

/** An entry in the browser's history: what is open at it, and what was open at each step before. */
export interface MapEntry {
  view: OpenView;
  trail: readonly OpenView[];
}

export type Step = { kind: 'stay' } | { kind: 'back'; by: number } | { kind: 'replace' } | { kind: 'push' };

const FIELDS = ['drink', 'brand', 'region', 'pours', 'bar', 'known', 'rate', 'places', 'type', 'people'] as const satisfies readonly (keyof OpenView)[];

/** One view as a string, the same for the same view. */
export const viewKey = (view: OpenView): string => JSON.stringify(FIELDS.map((f) => view[f]));

const isOff = (value: OpenView[keyof OpenView]) => value === null || value === false || (Array.isArray(value) && value.length === 0);

/** Whether `next` is `now` with something closed and nothing opened. */
export function isUnder(next: OpenView, now: OpenView): boolean {
  if (viewKey(next) === viewKey(now)) return false;
  return FIELDS.every(
    (f) => isOff(next[f]) || JSON.stringify(next[f]) === JSON.stringify(now[f]) || (f === 'pours' && now.pours === 'reset' && next.pours === 'log')
  );
}

/**
 * How the history follows from one view to the next:
 * - closing goes back to the step that was under it, if there was one;
 * - the list of places and a rating are passed through: what they lead to takes their step;
 * - closing what a link opened, with nothing under it, takes its step too;
 * - anything else is a step on.
 */
export function stepTo(next: OpenView, { view, trail }: MapEntry): Step {
  const key = viewKey(next);
  if (key === viewKey(view)) return { kind: 'stay' };
  const closing = isUnder(next, view);
  const under = trail.map(viewKey).lastIndexOf(key);
  if (under >= 0 && (closing || under === trail.length - 1)) return { kind: 'back', by: trail.length - under };
  return view.places || view.rate || closing ? { kind: 'replace' } : { kind: 'push' };
}

/** The entry the browser holds, or null when it is not one of the map's. */
export function readEntry(state: unknown): MapEntry | null {
  const entry = (state as { map?: MapEntry } | null)?.map;
  return entry?.view && Array.isArray(entry.trail) ? entry : null;
}
