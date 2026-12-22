import { describe, expect, it } from 'vitest';
import type { OpenBar } from '@/lib/device-store';
import {
  barMenuSource,
  barNameOf,
  isOpenBarFresh,
  menuItemsFrom,
  OPEN_BAR_TTL_HOURS,
  openBarRecord,
  pickFor,
  rateRequestFor,
  risenDrink,
  venueFromSaved,
  type Venue,
} from '@/lib/drinks/open-bar';

const NOW = Date.parse('2026-11-28T22:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60 * 1000).toISOString();

describe('isOpenBarFresh', () => {
  it('stays fresh within the TTL window and expires after', () => {
    expect(isOpenBarFresh(ago(0), NOW)).toBe(true);
    expect(isOpenBarFresh(ago(90), NOW)).toBe(true);
    expect(isOpenBarFresh(ago(OPEN_BAR_TTL_HOURS * 60 - 1), NOW)).toBe(true);
    expect(isOpenBarFresh(ago(OPEN_BAR_TTL_HOURS * 60), NOW)).toBe(false);
    expect(isOpenBarFresh(ago(OPEN_BAR_TTL_HOURS * 60 + 60), NOW)).toBe(false);
  });

  it('rejects missing, invalid, or future timestamps', () => {
    expect(isOpenBarFresh(undefined, NOW)).toBe(false);
    expect(isOpenBarFresh('invalid', NOW)).toBe(false);
    expect(isOpenBarFresh(new Date(NOW + 60_000).toISOString(), NOW)).toBe(false);
  });
});

describe('risenDrink', () => {
  it('picks the highest-ranked climber excluding the rated drink', () => {
    const before = ['Negroni', 'Last Word', 'Daiquiri'];
    const after = ['Last Word', 'Daiquiri'];
    expect(risenDrink(before, after, 'Negroni')).toEqual({ name: 'Last Word', rank: 1, climbed: 1 });
  });

  it('ignores the rated drink itself even if it rose', () => {
    const before = ['Negroni', 'Last Word', 'Daiquiri'];
    const after = ['Daiquiri', 'Negroni', 'Last Word'];
    expect(risenDrink(before, after, 'Daiquiri')).toBeNull();
  });

  it('returns null when order did not change', () => {
    const order = ['Negroni', 'Last Word', 'Daiquiri'];
    expect(risenDrink(order, order, 'Negroni')).toBeNull();
  });
});

const AT = { lat: 45.52, lon: -122.68 };
const ACCOUNT = { did: 'did:plc:abc123', sharedPours: true };
const saved = (over: Partial<OpenBar> = {}): OpenBar => ({
  name: 'The Rookery',
  at: AT,
  osmId: 'node/1',
  account: ACCOUNT,
  lines: ['## Cocktails', 'Negroni'],
  openedAt: ago(30),
  ...over,
});

describe("the open bar's name", () => {
  it("is the venue's own, else the name typed for a menu in hand, else none", () => {
    expect(barNameOf(null, 'Typed')).toBeNull();
    expect(barNameOf({ name: ' The Rookery ' }, 'Typed')).toBe('The Rookery');
    expect(barNameOf({ name: null }, '  Kitchen ')).toBe('Kitchen');
    expect(barNameOf({ name: null }, '   ')).toBeNull();
  });
});

describe('where a bar’s menu is, for a pour logged there', () => {
  const open = { venue: { name: 'The Rookery' } as Venue, barName: 'The Rookery' };

  it('is the bar open now, matched by its words, not case or spacing', () => {
    expect(barMenuSource(' the rookery ', open, saved(), NOW)).toBe('open');
  });

  it('is the bar saved on the device while it is fresh', () => {
    const none = { venue: null, barName: null };
    expect(barMenuSource('The Rookery', none, saved(), NOW)).toBe('saved');
    expect(barMenuSource('The Rookery', none, saved({ openedAt: ago(OPEN_BAR_TTL_HOURS * 60) }), NOW)).toBeNull();
    expect(barMenuSource('Elsewhere', none, saved(), NOW)).toBeNull();
    expect(barMenuSource('  ', open, saved(), NOW)).toBeNull();
  });

  it('prefers the open bar to a saved one of the same name', () => {
    expect(barMenuSource('The Rookery', open, saved(), NOW)).toBe('open');
  });
});

describe('opening a saved bar again', () => {
  it('keeps where it is and whose it is, and its lines only when asked', () => {
    expect(venueFromSaved(saved())).toEqual({ name: 'The Rookery', at: AT, osmId: 'node/1', account: ACCOUNT });
    expect(venueFromSaved(saved(), true).initialLines).toEqual(['## Cocktails', 'Negroni']);
    expect(venueFromSaved(saved({ lines: [] }), true)).not.toHaveProperty('initialLines');
  });
});

describe('keeping the open bar on the device', () => {
  const items = menuItemsFrom(['## Cocktails', 'Negroni'], {});

  it('keeps nothing with no name and no menu', () => {
    expect(openBarRecord({ name: null }, null, [])).toBeNull();
  });

  it('keeps the name, the place and the menu’s lines, and round-trips them', () => {
    const now = new Date(NOW);
    const record = openBarRecord({ name: 'The Rookery', at: AT, osmId: 'node/1', account: ACCOUNT }, 'The Rookery', items, {}, now);
    expect(record).toEqual(saved({ openedAt: now.toISOString() }));
    expect(menuItemsFrom(record!.lines, {})).toEqual(items);
  });

  it('keeps a menu in hand with no name', () => {
    expect(openBarRecord({ name: null }, null, items)?.name).toBeNull();
  });
});

describe('a pick and Rate this carry the bar', () => {
  const venue: Venue = { name: 'The Rookery', at: AT, account: ACCOUNT };
  const now = new Date(NOW);

  it('at the bar open on the map, with where it is and whose it is', () => {
    expect(pickFor('Negroni', venue, 'The Rookery', now)).toEqual({ drink: 'Negroni', bar: 'The Rookery', at: AT, account: ACCOUNT, pickedAt: now.toISOString() });
    expect(rateRequestFor('Negroni', venue, 'The Rookery')).toEqual({
      drink: 'Negroni',
      draft: { drink: 'Negroni', bar: 'The Rookery', at: AT, account: ACCOUNT },
    });
  });

  it('at a name typed for a menu in hand, with no place and no account', () => {
    const inHand: Venue = { name: null, at: AT, account: ACCOUNT };
    expect(pickFor('Negroni', inHand, 'Kitchen', now)).toEqual({ drink: 'Negroni', bar: 'Kitchen', pickedAt: now.toISOString() });
    expect(rateRequestFor('Negroni', inHand, 'Kitchen')).toEqual({ drink: 'Negroni', draft: { drink: 'Negroni', bar: 'Kitchen' } });
  });

  it('at home with a menu and no name; with no bar, the drink alone', () => {
    expect(pickFor('Negroni', { name: null }, null, now)).toEqual({ drink: 'Negroni', atHome: true, pickedAt: now.toISOString() });
    expect(pickFor('Negroni', null, null, now)).toEqual({ drink: 'Negroni', pickedAt: now.toISOString() });
    expect(rateRequestFor('Negroni', { name: null }, null)).toEqual({ drink: 'Negroni' });
    expect(rateRequestFor('Negroni', null, null)).toEqual({ drink: 'Negroni' });
  });
});
