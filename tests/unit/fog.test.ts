import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '@/lib/drinks/data';
import { isStaple, staples } from '@/lib/map/drawn';
import { ASK_AT_ONCE, clearShare, drinksToAsk, fogAt, fogOf, mostTelling, sampleFog } from '@/lib/palate/fog';
import type { RatedRecord } from '@/lib/palate/ratings';
import { buildTerrain, SIGNAL_SD, type TerrainStart } from '@/lib/palate/terrain';

const start: TerrainStart = { x: 4, y: -2, variance: { x: 4, y: 4 } };
const none = { smoke: false, bitter: false, anise: false };
const pour = (name: string, hedonic: number): RatedRecord => ({ drink: { name }, rating: { hedonic } });
const memory = (name: string, hedonic: number): RatedRecord => ({ $type: 'app.cotidal.recollection', ...pour(name, hedonic) });
const drink = (name: string) => drinkDatabase.find((d) => d.name === name)!;
const negroni = drink('Negroni');

describe('Fog', () => {
  test('the questions alone clear nothing', () => {
    const t = buildTerrain(start, []);
    expect(fogOf(SIGNAL_SD)).toBe(1);
    expect(clearShare(t)).toBe(0);
    expect(sampleFog(t).rows.flat().every((f) => f === 1)).toBe(true);
  });

  test('a pour clears its own ground, a memory less of it, and the far side of the map stays fogged', () => {
    const poured = buildTerrain(start, [pour('Negroni', 9)]);
    const remembered = buildTerrain(start, [memory('Negroni', 9)]);
    const at = (t: typeof poured) => fogAt(t, negroni.x, negroni.y);
    expect(at(poured)).toBeLessThan(0.1);
    expect(at(remembered)).toBeGreaterThan(at(poured));
    expect(at(remembered)).toBeLessThan(0.8);
    expect(fogAt(poured, -negroni.x, -negroni.y)).toBe(1);
  });

  test('a drink disliked clears as much as one liked', () => {
    expect(clearShare(buildTerrain(start, [pour('Negroni', 1)]))).toBeCloseTo(clearShare(buildTerrain(start, [pour('Negroni', 9)])));
  });

  test('the grid is laid out as the ground is: a row per y, from the foot of the map', () => {
    const t = buildTerrain(start, [pour('Negroni', 9)]);
    const { step, rows } = sampleFog(t);
    expect(rows).toHaveLength(20 / step + 1);
    expect(rows[2][5]).toBe(fogAt(t, -10 + 5 * step, -10 + 2 * step));
  });
});

describe('Which drinks to ask about', () => {
  test('well-known drinks, each once, none rated, asked before, or avoided', () => {
    const t = buildTerrain(start, [memory('Mojito', 7)]);
    const first = drinksToAsk(t, { ...none, bitter: true }, new Set());
    expect(first).toHaveLength(ASK_AT_ONCE);
    expect(first.every(isStaple)).toBe(true);
    expect(first.some((d) => d.isBitter || d.name === 'Mojito')).toBe(false);
    const more = drinksToAsk(t, none, new Set(first.map((d) => d.name)));
    expect(new Set([...first, ...more].map((d) => d.name)).size).toBe(2 * ASK_AT_ONCE);
  });

  test('runs out rather than repeating', () => {
    const t = buildTerrain(start, []);
    expect(drinksToAsk(t, none, new Set(staples.map((d) => d.name)))).toEqual([]);
    expect(drinksToAsk(t, none, new Set(), 500)).toHaveLength(staples.length);
  });

  test('the ones chosen clear more of the map than the staples as listed', () => {
    const t = buildTerrain(start, []);
    const cleared = (names: string[]) => clearShare(buildTerrain(start, names.map((n) => memory(n, 7))));
    const chosen = cleared(drinksToAsk(t, none, new Set()).map((d) => d.name));
    expect(chosen).toBeGreaterThan(cleared(staples.slice(0, ASK_AT_ONCE).map((d) => d.name)) * 1.2);
  });

  test('what is already rated is not worth asking around again', () => {
    const [near, far] = [drink('Boulevardier'), drink('Mojito')];
    const t = buildTerrain(start, [pour('Negroni', 9), pour('Old Fashioned', 8), pour('Manhattan', 8)]);
    expect(mostTelling(t, [near, far], 1)).toEqual([far]);
  });
});
