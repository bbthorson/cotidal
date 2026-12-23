import { describe, expect, test } from 'vitest';
import type { DrinkPick, OpenBar } from '@/lib/device-store';
import { OPEN_BAR_TTL_HOURS } from '@/lib/drinks/open-bar';
import { arrivalFor, venueFromPublished } from '@/lib/map/arrival';

const NOW = Date.parse('2026-12-01T22:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60 * 1000).toISOString();
const SAVED: OpenBar = { name: 'The Rookery', osmId: 'node/1', lines: ['Negroni'], openedAt: ago(30) };
const ELSEWHERE: DrinkPick = { drink: 'Negroni', bar: 'Dante', pickedAt: ago(20) };
/** A reload, unless `returning` is false: a visit by a link. */
const arrive = (query: string, saved: OpenBar | null = SAVED, pick: DrinkPick | null = null, returning = true) =>
  arrivalFor(new URLSearchParams(query), { saved, pick, returning, now: NOW });

describe('arriving on the map', () => {
  test('a drink in the address opens its card, before any bar', () => {
    expect(arrive('drink=negroni&menu=1').action).toEqual({ kind: 'drink', drink: 'Negroni' });
  });

  test('a rating link’s drink is the pour’s, so the saved bar opens instead', () => {
    expect(arrive('rate=negroni&drink=negroni').action.kind).toBe('open');
    expect(arrive('draft=1&drink=negroni', null).action).toEqual({ kind: 'none' });
  });

  test('a menu handed over opens it, with or without a bar named', () => {
    expect(arrive('menu=1&bar=Rookery&item=Negroni&item=Daiquiri').action).toEqual({
      kind: 'open',
      venue: { name: 'Rookery', initialLines: ['Negroni', 'Daiquiri'] },
    });
    expect(arrive('menu=1').action).toEqual({ kind: 'open', venue: { name: null } });
  });

  test('a bar in the address is already open, whatever was saved', () => {
    expect(arrive('venue=%20rookery.example%20').action).toEqual({ kind: 'none' });
  });

  test('a bar opened in the last few hours opens again on a reload, with its menu; a link to the map is the map, and offers it', () => {
    expect(arrive('').action).toEqual({ kind: 'open', venue: { name: 'The Rookery', osmId: 'node/1', initialLines: ['Negroni'] } });
    expect(arrive('', SAVED, null, false).action).toEqual({ kind: 'offer-bar', bar: 'The Rookery' });
  });

  test('a pick made there opens the bar again; one made elsewhere leads the card, so the bar is only offered', () => {
    expect(arrive('', SAVED, { ...ELSEWHERE, bar: 'the rookery' }).action.kind).toBe('open');
    expect(arrive('', SAVED, ELSEWHERE).action).toEqual({ kind: 'offer-bar', bar: 'The Rookery' });
  });

  test('a bar put away for the whole map stays away on a reload, and is offered', () => {
    expect(arrive('', { ...SAVED, away: true }).action).toEqual({ kind: 'offer-bar', bar: 'The Rookery' });
  });

  test('a stale bar is forgotten, pick or not', () => {
    const stale = { ...SAVED, openedAt: ago(OPEN_BAR_TTL_HOURS * 60) };
    expect(arrive('', stale).action).toEqual({ kind: 'forget-bar' });
    expect(arrive('', stale, ELSEWHERE).action).toEqual({ kind: 'forget-bar' });
  });

  test('nothing to do with nothing saved', () => {
    expect(arrive('', null)).toEqual({ region: null, action: { kind: 'none' } });
  });

  test('your pours asked for stay open: a bar kept from before is offered, not opened over them', () => {
    expect(arrive('pours=1').action).toEqual({ kind: 'offer-bar', bar: 'The Rookery' });
  });

  test('a region narrows the map whatever else happens', () => {
    expect(arrive('region=surf&drink=negroni').region).toBe('surf');
    expect(arrive('region=surf').region).toBe('surf');
    expect(arrive('region=nowhere').region).toBeNull();
  });
});

describe("a bar's published menu", () => {
  test('opens with its lines and its account', () => {
    const venue = venueFromPublished({
      status: 'ok',
      actor: { did: 'did:plc:abc123' },
      venue: { name: 'The Rookery', sharedPours: true, menu: { sections: [{ name: 'Cocktails', items: [{ name: 'Negroni', description: null, price: { amount: 1450, currency: 'USD' } }, { name: 'Last Word', description: null, price: { amount: 1800, currency: 'CHF' } }] }] } },
    });
    expect(venue?.name).toBe('The Rookery');
    // A price a line can't carry back is left off, not run into the name.
    expect(venue?.initialLines).toEqual(['## Cocktails', 'Negroni $14.50', 'Last Word']);
    expect(venue?.published).toEqual(venue?.initialLines);
    expect(venue?.account).toEqual({ did: 'did:plc:abc123', sharedPours: true });
  });

  test('is nothing when the read found none', () => {
    expect(venueFromPublished(null)).toBeNull();
    expect(venueFromPublished({ status: 'not-found' })).toBeNull();
    expect(venueFromPublished({ status: 'ok' })).toBeNull();
  });
});
