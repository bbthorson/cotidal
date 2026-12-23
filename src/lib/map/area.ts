import { roundTenth } from './coordinates';

/**
 * Part of the map someone chose: a coordinate and how far from it, in map
 * points. It is circled on the map, and the list in the card is what is
 * inside it, nearest first (docs/design-system.md, Coordinates).
 */
export interface Area {
  x: number;
  y: number;
  distance: number;
}

/** The ends of each axis, and how near and far the distance goes. */
export const AXIS_END = 10;
export const DISTANCE = { min: 1, max: 10, start: 4 } as const;

const within = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** An area to start from, around a point, in whole points as the control sets it. */
export function areaAround(point: { x: number; y: number } | null | undefined): Area {
  const whole = (v: number) => within(Math.round(v) || 0, -AXIS_END, AXIS_END);
  return { x: whole(point?.x ?? 0), y: whole(point?.y ?? 0), distance: DISTANCE.start };
}

/** `near=4,-2,3` as an area, or null for anything that is not three numbers on the map. */
export function areaParam(value: string | null | undefined): Area | null {
  const parts = (value ?? '').split(',').map((part) => part.trim());
  if (parts.length !== 3 || parts.some((part) => !/^-?\d{1,2}(\.\d+)?$/.test(part))) return null;
  const [x, y, distance] = parts.map((part) => roundTenth(Number(part)));
  if (Math.abs(x) > AXIS_END || Math.abs(y) > AXIS_END || distance < DISTANCE.min || distance > DISTANCE.max) return null;
  return { x, y, distance };
}

export const areaValue = (area: Area): string => [area.x, area.y, area.distance].map(roundTenth).join(',');

/** What is inside the area, nearest first; as near as each other, in the order given. With no area, everything as it was. */
export function nearestIn<T extends { x: number; y: number }>(drinks: readonly T[], area: Area | null): T[] {
  if (!area) return [...drinks];
  const from = (d: T) => Math.hypot(d.x - area.x, d.y - area.y);
  return drinks.filter((d) => from(d) <= area.distance).sort((a, b) => from(a) - from(b));
}
