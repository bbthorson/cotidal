import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '@/lib/drinks/data';
import { actorParam, readMapView, readPours, viewHref, withDrinkAndRegion, withPours } from '@/lib/map/map-url';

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

describe('a tap on a drink or a region', () => {
  const ORIGIN = 'https://cotidal.example';
  const tap = (path: string, drink: { slug: string } | null, region: 'surf' | null) => withDrinkAndRegion(ORIGIN + path, drink, region);

  test('sets drink= and region= and keeps every other parameter', () => {
    expect(tap('/?palate=alice.bsky.social&q=gin#card', { slug: 'negroni' }, 'surf')).toBe('/?palate=alice.bsky.social&q=gin&drink=negroni&region=surf#card');
  });

  test('closing takes them out', () => {
    expect(tap('/?drink=negroni&region=surf&palate=alice.bsky.social', null, null)).toBe('/?palate=alice.bsky.social');
  });

  test('is nothing when the address would not change', () => {
    expect(tap('/?drink=negroni', { slug: 'negroni' }, null)).toBeNull();
    expect(tap('/', null, null)).toBeNull();
  });

  test('leaves a rating link alone: its drink= is the pour’s', () => {
    expect(tap('/?rate=negroni', { slug: 'daiquiri' }, null)).toBeNull();
    expect(tap('/?draft=1&drink=negroni', null, 'surf')).toBeNull();
  });

  test('what is written reads back as the same view', () => {
    const next = tap('/?palate=alice.bsky.social', negroni, 'surf');
    const view = read(new URL(next!, ORIGIN).search.slice(1));
    expect(view.drink?.name).toBe(negroni.name);
    expect(view.region).toBe('surf');
    expect(view.palate).toBe('alice.bsky.social');
  });
});

test('your pours open and close in the address, and a drink opened puts them away', () => {
  expect(withPours('https://x.example/?q=', 'log')).toBe('/?q=&pours=1');
  const resetting = withPours('https://x.example/', 'reset');
  expect(readPours(new URL(resetting, 'https://x.example').searchParams)).toBe('reset');
  expect(readPours(new URLSearchParams('pours=1'))).toBe('log');
  expect(withPours('https://x.example/?type=wine&pours=1', null)).toBe('/?type=wine');
  expect(withDrinkAndRegion('https://x.example/?pours=1', negroni, null)).toBe('/?drink=negroni');
});
