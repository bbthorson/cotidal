import { describe, expect, test } from 'vitest';
import { isUnder, readEntry, stepTo, type OpenView } from '@/lib/map/map-history';

const home: OpenView = { drink: null, brand: null, region: null, pours: null, bar: null, known: false, rate: false, places: false, type: null, people: [] };
const open = (over: Partial<OpenView>): OpenView => ({ ...home, ...over });
const drink = open({ drink: 'negroni' });
const places = open({ places: true });
const bar = open({ bar: 'attaboy' });

describe('a step in the browser’s history', () => {
  test('opening is a step on, and nothing changed is none', () => {
    expect(stepTo(drink, { view: home, trail: [] })).toEqual({ kind: 'push' });
    expect(stepTo(open({ drink: 'negroni' }), { view: drink, trail: [home] })).toEqual({ kind: 'stay' });
    // Another drink from a drink's own card.
    expect(stepTo(open({ drink: 'martini' }), { view: drink, trail: [home] })).toEqual({ kind: 'push' });
  });

  test('closing goes back to the step it was opened from, however many steps ago', () => {
    expect(stepTo(home, { view: drink, trail: [home] })).toEqual({ kind: 'back', by: 1 });
    expect(stepTo(home, { view: open({ drink: 'martini' }), trail: [home, drink] })).toEqual({ kind: 'back', by: 2 });
    expect(stepTo(open({ pours: 'log' }), { view: open({ pours: 'reset' }), trail: [home, open({ pours: 'log' })] })).toEqual({ kind: 'back', by: 1 });
  });

  test('closing what a link opened takes its step, so Back does not open it again', () => {
    expect(stepTo(home, { view: drink, trail: [] })).toEqual({ kind: 'replace' });
    expect(stepTo(open({ pours: 'log' }), { view: open({ pours: 'reset' }), trail: [] })).toEqual({ kind: 'replace' });
  });

  test('a place chosen takes the step of the list it was chosen from', () => {
    expect(stepTo(bar, { view: places, trail: [home] })).toEqual({ kind: 'replace' });
    // From a bar a link opened, Anywhere is a step on from the bar.
    expect(stepTo(home, { view: open({ bar: 'attaboy', places: true }), trail: [bar] })).toEqual({ kind: 'replace' });
    // From one opened out of Anywhere, it is the way back.
    expect(stepTo(home, { view: open({ bar: 'attaboy', places: true }), trail: [home, bar] })).toEqual({ kind: 'back', by: 2 });
  });

  test('a rating leads on without staying behind', () => {
    const rating = open({ rate: true });
    expect(stepTo(bar, { view: rating, trail: [home] })).toEqual({ kind: 'replace' });
    expect(stepTo(home, { view: rating, trail: [home] })).toEqual({ kind: 'back', by: 1 });
  });
});

test('a view is under another only when nothing in it is new', () => {
  expect(isUnder(home, drink)).toBe(true);
  expect(isUnder(home, home)).toBe(false);
  expect(isUnder(open({ region: 'surf' }), drink)).toBe(false);
  expect(isUnder(open({ people: ['a.test'] }), open({ people: ['a.test', 'b.test'] }))).toBe(false);
});

test('only the map’s own entries are read', () => {
  expect(readEntry(null)).toBeNull();
  expect(readEntry({ question: 2 })).toBeNull();
  expect(readEntry({ map: { view: home, trail: [] } })).toEqual({ view: home, trail: [] });
});
