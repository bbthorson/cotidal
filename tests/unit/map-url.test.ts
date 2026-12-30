import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '@/lib/drinks/data';
import type { OpenView } from '@/lib/map/map-history';
import { actorParam, addressOf, readGuess, readMapView, readPours, viewHref } from '@/lib/map/map-url';

/**
 * The map's address (`map-url.ts`): one vocabulary, `drink=` and `palate=`,
 * read and written in one place, every value checked as the rest of the code
 * checks it.
 */
const read = (query: string) => readMapView(new URLSearchParams(query));
const negroni = drinkDatabase.find((d) => d.name === 'Negroni')!;

describe('reading an address', () => {
  test('a drink by its slug or its name, or nothing for a drink the map does not know', () => {
    expect(read('drink=negroni').drink?.name).toBe('Negroni');
    expect(read('drink=Negroni').drink?.name).toBe('Negroni');
    expect(read('drink=no-such-drink').drink).toBeNull();
    expect(read('').drink).toBeNull();
  });

  test('a brand of that drink’s own, by its slug or as the drink; never one made up, or another drink’s', () => {
    expect(read('drink=hard-seltzer&brand=white-claw')).toMatchObject({ drink: { name: 'Hard Seltzer' }, brand: 'White Claw' });
    expect(read('drink=White Claw')).toMatchObject({ drink: { name: 'Hard Seltzer' }, brand: 'White Claw' });
    for (const query of ['drink=hard-seltzer', 'drink=hard-seltzer&brand=best-seltzer-ever', 'drink=hard-seltzer&brand=spiked-seltzer', 'drink=negroni&brand=white-claw', 'brand=white-claw', 'draft=1&drink=White Claw&brand=white-claw']) {
      expect(read(query).brand, query).toBeNull();
    }
  });

  test('on a rating link, drink= belongs to the pour, not the view', () => {
    expect(read('rate=&drink=negroni').drink).toBeNull();
    expect(read('draft=1&drink=negroni').drink).toBeNull();
  });

  test('a palate by handle or DID, as typed: case and a leading @ do not matter; anything else is dropped', () => {
    expect(read('palate=@Alice.bsky.social').palate).toBe('alice.bsky.social');
    expect(read('palate=did:plc:abcdefghijklmnopqrstuvwx').palate).toBe('did:plc:abcdefghijklmnopqrstuvwx');
    expect(read('palate=not a handle').palate).toBeNull();
    expect(read('palate=alice').palate).toBeNull();
    expect(read('palate=did:nope').palate).toBeNull();
    expect(actorParam('  ')).toBeNull();
  });
});

describe('writing an address', () => {
  test('the same view is always the same link: drink first, by slug', () => {
    expect(viewHref('/', { palate: 'Alice.bsky.social', drink: negroni })).toBe('/?drink=negroni&palate=alice.bsky.social');
    expect(viewHref('/', { drink: 'negroni' })).toBe('/?drink=negroni');
    expect(viewHref('/', { with: '@Bob.bsky.social', palate: 'alice.bsky.social' })).toBe('/?palate=alice.bsky.social&with=bob.bsky.social');
    expect(read('palate=alice.bsky.social&with=@Bob.bsky.social').with).toBe('bob.bsky.social');
    expect(read('with=not a handle').with).toBeNull();
    expect(viewHref('/', {})).toBe('/');
  });

  test('what is written reads back as the same view', () => {
    for (const d of drinkDatabase) {
      const href = viewHref('/', { drink: d, palate: 'bbthorson.bsky.social' });
      const view = read(new URL(href, 'https://x.example').search.slice(1));
      expect(view.drink?.name, d.name).toBe(d.name);
      expect(view.palate).toBe('bbthorson.bsky.social');
    }
  });

  test('a palate that does not check is left out rather than written', () => {
    expect(viewHref('/', { palate: 'not a handle' })).toBe('/');
  });
});

test('the two questions over a menu: not asked for, asked for, or with the first answered', () => {
  const read = (query: string) => readGuess(new URLSearchParams(query));
  expect(read('venue=174rich.test')).toBeNull();
  expect(read('guess=')).toEqual({ option: null });
  expect(read('guess=2')).toEqual({ option: 2 });
  expect(read('guess=-1')).toEqual({ option: null });
});

describe('the address of what is open on the map', () => {
  const ORIGIN = 'https://cotidal.example';
  const nothing: OpenView = { drink: null, brand: null, region: null, pours: null, bar: null, known: false, rate: false, places: false, type: null, people: [] };
  const at = (path: string, open: Partial<OpenView>, sameBar = true) => addressOf(ORIGIN + path, { ...nothing, ...open }, sameBar);

  test('sets what is open and keeps every other parameter', () => {
    expect(at('/?palate=alice.bsky.social&q=gin#card', { drink: 'negroni', region: 'surf' })).toBe('/?palate=alice.bsky.social&q=gin&drink=negroni&region=surf#card');
    expect(at('/', { type: 'Wine', people: ['a.test'] })).toBe('/?with=a.test&type=wine');
    expect(at('/?with=a.test', { people: ['a.test', 'b.test'] })).toBe('/?table=a.test%2Cb.test');
  });

  test('a brand goes with its drink, and out with it', () => {
    expect(at('/', { drink: 'hard-seltzer', brand: 'white-claw' })).toBe('/?drink=hard-seltzer&brand=white-claw');
    expect(at('/?drink=hard-seltzer&brand=white-claw', { drink: 'negroni' })).toBe('/?drink=negroni');
    expect(at('/?drink=hard-seltzer&brand=white-claw', {})).toBe('/');
  });

  test('closing takes it out', () => {
    expect(at('/?drink=negroni&region=surf&palate=alice.bsky.social&type=wine&known=1&pours=1', {})).toBe('/?palate=alice.bsky.social');
  });

  test('a bar in the address goes with the bar', () => {
    expect(at('/?venue=174rich.test', { drink: 'negroni', bar: '174 rich' })).toBe('/?venue=174rich.test&drink=negroni');
    expect(at('/?venue=174rich.test', {}, false)).toBe('/');
    expect(at('/?venue=174rich.test&guess=1', {}, false)).toBe('/');
  });

  test('leaves a rating link alone until the rating is closed: its drink= is the pour’s', () => {
    expect(at('/?rate=negroni', { rate: true })).toBe('/?rate=negroni');
    expect(at('/?draft=1&drink=negroni&type=wine', { type: 'Wine' })).toBe('/?type=wine');
  });

  test('what is written reads back as the same view', () => {
    const search = new URL(at('/?palate=alice.bsky.social', { drink: negroni.slug, region: 'surf', pours: 'reset' }), ORIGIN).searchParams;
    expect(readMapView(search)).toMatchObject({ drink: { name: negroni.name }, region: 'surf', palate: 'alice.bsky.social' });
    expect(readPours(search)).toBe('reset');
  });
});
