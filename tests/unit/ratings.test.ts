import { describe, expect, test } from 'vitest';
import { chart, publicMap } from '@/lib/copy';
import { drinkDatabase } from '@/lib/drinks/data';
import { scoreDrinks } from '@/lib/drinks/menu-rank';
import { RATING_SD, settledRatings, sourceOf, tasteRatings, type RatedRecord } from '@/lib/palate/ratings';
import { buildTerrain, drinkHeight, evidenceAt, heightAt, kindOf } from '@/lib/palate/terrain';
import { recollectionRecord, withRecollections } from '@/lib/pours/recollections';

/**
 * A drink rated from memory against one rated as it was drunk
 * (`src/lib/palate/ratings.ts`): the same score, held less firmly.
 */

const AT = '2026-12-01T20:00:00.000Z';
const poured = (name: string, hedonic: number): RatedRecord => ({ $type: 'app.cotidal.pour', drink: { name }, rating: { hedonic }, createdAt: AT });
const recalled = (name: string, hedonic: number) => recollectionRecord({ drinkName: name, hedonic }, AT);
const drink = (name: string) => drinkDatabase.find((d) => d.name === name)!;
const start = { x: 0, y: 0, variance: { x: 9, y: 9 } };
const heightOf = (name: string, ratings: RatedRecord[]) => drinkHeight(buildTerrain(start, ratings), drink(name));

describe('what a memory counts for', () => {
  test('it moves the ground the way a pour does, but less, and leaves it less sure', () => {
    const [none, memory, pour] = [[], [recalled('Negroni', 9)], [poured('Negroni', 9)]].map((r) => heightOf('Negroni', r));
    expect(RATING_SD.memory).toBeGreaterThan(RATING_SD.pour);
    expect(memory.rating).toBeGreaterThan(none.rating);
    expect(memory.rating).toBeLessThan(pour.rating);
    expect(memory.sd).toBeLessThan(none.sd);
    expect(memory.sd).toBeGreaterThan(pour.sd);
    // A memory of a drink you disliked lowers it, by less than a pour would.
    expect(heightOf('Negroni', [recalled('Negroni', 1)]).rating).toBeLessThan(none.rating);
    expect(heightOf('Negroni', [recalled('Negroni', 1)]).rating).toBeGreaterThan(heightOf('Negroni', [poured('Negroni', 1)]).rating);
  });

  test('a pour of the same drink outweighs it: remembered a 9, then rated 4, it stands nearer the 4', () => {
    const both = heightOf('Negroni', tasteRatings([poured('Negroni', 4)], [recalled('Negroni', 9)])).rating;
    expect(Math.abs(both - 4)).toBeLessThan(Math.abs(both - 9));
    expect(both).toBeGreaterThan(heightOf('Negroni', [poured('Negroni', 4)]).rating);
  });

  test('it never reads as a pour: no $type is a pour, and only a recollection is a memory', () => {
    expect(sourceOf({})).toBe('pour');
    expect(sourceOf(poured('Negroni', 9))).toBe('pour');
    expect(sourceOf(recalled('Negroni', 9))).toBe('memory');
  });
});

describe('which rating speaks for a drink', () => {
  test('the latest pour, whatever is remembered; with no pour, the latest memory', () => {
    const settled = settledRatings(tasteRatings([poured('Negroni', 4), poured('negroni', 8)], [recalled('Negroni', 9), recalled('Mojito', 7), recalled('mojito', 2)]));
    expect(settled.get('Negroni')).toEqual({ hedonic: 4, source: 'pour' });
    expect(settled.get('Mojito')).toEqual({ hedonic: 7, source: 'memory' });
  });

  test('a changed mind replaces the old memory, so saying it twice does not count twice', () => {
    const ratings = tasteRatings([], [recalled('Negroni', 9), recalled('negroni', 9), recalled('Negroni', 9)]);
    expect(ratings).toHaveLength(1);
    expect(withRecollections([recalled('Negroni', 3)], [recalled('negroni', 8)]).map((r) => r.rating.hedonic)).toEqual([8]);
  });

  test('a drink remembered as disliked leaves the menu, until a pour says otherwise', () => {
    const user = { x: -4, y: -6, filters: [] };
    const has = (ratings: RatedRecord[]) => scoreDrinks(user, undefined, ratings).some((d) => d.name === 'Negroni');
    expect(has([])).toBe(true);
    expect(has(tasteRatings([], [recalled('Negroni', 2)]))).toBe(false);
    expect(has(tasteRatings([poured('Negroni', 8)], [recalled('Negroni', 2)]))).toBe(true);
  });
});

describe('what a reason says', () => {
  test('a rating from memory says so, near a drink or of it; a pour says only its score', () => {
    const near = [{ name: 'Negroni', hedonic: 9, source: 'memory' as const }, { name: 'Manhattan', hedonic: 8, source: 'pour' as const }];
    expect(chart.reason(near)).toBe('Near your Negroni (9, from memory) and Manhattan (8)');
    expect(chart.reason([], near[0])).toBe('You gave it 9, from memory');
    expect(publicMap.reason([], near[1])).toBe('Rated 8');
  });

  test('evidence names each drink once, at the rating that speaks for it, and a pour before an equal memory', () => {
    const t = buildTerrain(start, tasteRatings([poured('Negroni', 4), poured('Negroni', 9)], [recalled('Negroni', 9)]));
    const d = drink('Boulevardier');
    const own = evidenceAt(t, d.x, d.y, kindOf(d)).filter((e) => e.drink.name === 'Negroni');
    expect(own.map(({ hedonic, source }) => ({ hedonic, source }))).toEqual([{ hedonic: 4, source: 'pour' }]);

    const n = drink('Negroni');
    const twins = [{ ...n, name: 'Remembered' }, { ...n, name: 'Poured' }];
    const pair = buildTerrain(start, [recalled('Remembered', 9), poured('Poured', 9)], twins);
    expect(evidenceAt(pair, n.x, n.y, kindOf(n))[0].drink.name).toBe('Poured');
    expect(heightAt(pair, n.x, n.y).rating).toBeGreaterThan(heightAt(buildTerrain(start, []), n.x, n.y).rating);
  });
});
