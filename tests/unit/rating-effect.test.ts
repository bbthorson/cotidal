import { describe, expect, test } from 'vitest';
import { moved, recollection } from '@/lib/copy';
import { drinkDatabase } from '@/lib/drinks/data';
import type { Side } from '@/lib/palate/compare';
import { ratingEffect } from '@/lib/palate/rating-effect';
import type { RatedRecord } from '@/lib/palate/ratings';
import { buildTerrain, drinkHeight } from '@/lib/palate/terrain';
import { movedView, rememberedLine } from '@/lib/views/moved-view';

const none = { smoke: false, bitter: false, anise: false };
const pour = (name: string, hedonic: number): RatedRecord => ({ drink: { name }, rating: { hedonic } });
const memory = (name: string, hedonic: number): RatedRecord => ({ $type: 'app.cotidal.recollection', ...pour(name, hedonic) });
const side = (ratings: RatedRecord[], aversions = none): Side => ({
  terrain: buildTerrain({ x: 4, y: -2, variance: { x: 4, y: 4 } }, ratings),
  point: { x: 4, y: -2 },
  aversions,
});
const same = (n: string) => n;
/** Rate one drink after others, and what it did. */
const rate = (r: RatedRecord, before: RatedRecord[] = [], aversions = none) =>
  ratingEffect(side(before, aversions), side([r, ...before], aversions), r.drink.name);

describe('What a rating did to the map', () => {
  test('a drink liked lifts the ones near it, one disliked lowers them, and either clears fog', () => {
    const up = rate(pour('Negroni', 9));
    const down = rate(pour('Negroni', 1));
    expect(up.way).toBe('rose');
    expect(down.way).toBe('fell');
    expect(up.drinks.length).toBeGreaterThan(3);
    expect(up.drinks.map((d) => d.name)).not.toContain('Negroni');
    expect(up.clear.after).toBeGreaterThan(up.clear.before);
    expect(down.clear).toEqual(up.clear);
  });

  test('every drink it names did go that way, the first the most', () => {
    const before = [pour('Paloma', 9)];
    const effect = rate(pour('Negroni', 8), before);
    const by = effect.drinks.map((d) => drinkHeight(side([pour('Negroni', 8), ...before]).terrain, d).rating - drinkHeight(side(before).terrain, d).rating);
    expect(by.every((n) => n > 0)).toBe(true);
    expect(by).toEqual([...by].sort((a, b) => b - a));
  });

  test('a drink liked less than the map expected lowers the ones near it, and the words say why', () => {
    const effect = rate(pour('Paloma', 7), [pour('Paloma', 9), pour('Tom Collins', 9), pour('Margarita', 9)]);
    expect(effect.way).toBe('fell');
    expect(movedView(effect, 'Paloma', 7, same).body).toContain(moved.hadHigher);
  });

  test('a rating too near what the map expected to move another drink holds, though drinks sit near it', () => {
    expect(rate(pour('Negroni', 5)).way).toBe('held');
    const height = Math.round(drinkHeight(side([pour('Negroni', 8)]).terrain, drinkDatabase.find((d) => d.name === 'Negroni')!).rating);
    const effect = rate(pour('Negroni', height), [pour('Negroni', 8)]);
    expect(effect).toMatchObject({ way: 'held', drinks: [] });
    expect(movedView(effect, 'Negroni', height, same).title).toBe(moved.heldTitle);
  });

  test('a flavour avoided is not named', () => {
    expect(rate(pour('Negroni', 9), [], { ...none, smoke: true }).drinks.some((d) => d.hasSmoke)).toBe(false);
  });

  test('a rating the ground never took in claims nothing', () => {
    expect(rate(pour('Retsina', 9)).way).toBe('unread');
    expect(movedView(rate(pour('Retsina', 9)), 'Retsina', 9, same).body).toBe(moved.unlisted('Retsina'));
    // Shared with a bar alone: the log it is drawn from is as it was.
    const unshared = ratingEffect(side([]), side([]), 'Negroni');
    expect(movedView(unshared, 'Negroni', 9, same)).toEqual({ title: moved.plainTitle, body: moved.unread, clear: null });
  });

  test('a memory scored again replaces the last, and still says what changed', () => {
    const effect = ratingEffect(side([memory('Negroni', 9)]), side([memory('Negroni', 3)]), 'Negroni');
    expect(effect.way).toBe('fell');
    expect(movedView(effect, 'Negroni', 3, same).clear).toBeNull();
    expect(rememberedLine(effect, 'Negroni', 3, same)).toMatch(/^Noted\. \d+ drinks fell\. /);
    expect(rememberedLine(null, 'Negroni', 3, same)).toBe(`${recollection.noted} ${recollection.again}`);
  });

  test('no word of it is a predicted score', () => {
    const { title, body } = movedView(rate(pour('Negroni', 9)), 'Negroni', 9, same);
    expect(title).toBe(moved.title(rate(pour('Negroni', 9)).drinks.length, 'rose'));
    expect(body).not.toMatch(/\d/);
  });
});
