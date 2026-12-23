import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '../../src/lib/drinks/data';
import { areaAround, areaParam, areaValue, insideArea } from '../../src/lib/map/area';
import { readMapView, viewHref } from '../../src/lib/map/map-url';
import { buildHomeLists } from '../../src/lib/views/home-view';

const area = { x: 4, y: -2, distance: 3 };

describe('an area of the map', () => {
  test('keeps what is inside it, nearest first with no taste to order by', () => {
    const inside = insideArea(drinkDatabase, area, false);
    const from = inside.map((d) => Math.hypot(d.x - 4, d.y + 2));
    expect(from.length).toBeGreaterThan(3);
    expect(from).toEqual([...from].sort((a, b) => a - b));
    expect(Math.max(...from)).toBeLessThanOrEqual(3);
    expect(inside).toHaveLength(drinkDatabase.filter((d) => Math.hypot(d.x - 4, d.y + 2) <= 3).length);
  });

  test('a taste keeps its order', () => {
    const ranked = [...drinkDatabase].reverse();
    expect(insideArea(ranked, area, true)).toEqual(ranked.filter((d) => Math.hypot(d.x - 4, d.y + 2) <= 3));
  });

  test('with none chosen, everything stays in its order', () => {
    expect(insideArea(drinkDatabase, null, false)).toEqual(drinkDatabase);
  });

  test('starts in whole points, on the map', () => {
    expect(areaAround({ x: 3.6, y: -11 })).toMatchObject({ x: 4, y: -10 });
    expect(areaAround(null)).toMatchObject({ x: 0, y: 0 });
  });

  test('is in the address, and one that is off the map or not three numbers is dropped', () => {
    const href = viewHref('/', { near: area });
    expect(readMapView(new URLSearchParams(href.slice(2))).near).toEqual(area);
    expect(areaParam(areaValue({ x: -0.5, y: 0, distance: 10 }))).toEqual({ x: -0.5, y: 0, distance: 10 });
    for (const bad of [null, '', '4,-2', '4,-2,0', '4,-2,11', '14,0,3', 'a,b,c', '4,,3', '1e1,0,3']) expect(areaParam(bad), String(bad)).toBeNull();
  });

  test('where to next becomes one list of it, which is what the map draws', () => {
    const view = buildHomeLists({
      scored: drinkDatabase, side: null, settled: new Map(), lens: 'self', drinkType: 'Wine', area,
      tableMembers: [], tablePicks: [], reasonFor: () => null,
    });
    expect(view.lists).toHaveLength(1);
    const names = insideArea(drinkDatabase.filter((d) => d.type === 'Wine'), area, false).map((d) => d.name);
    expect(view.lists[0].drinks.map((d) => d.name)).toEqual(names);
    expect([...view.near!]).toEqual(names);
  });
});
