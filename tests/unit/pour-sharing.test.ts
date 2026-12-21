import { describe, expect, it } from 'vitest';
import { chooseReach, contextChanged, NO_SHARING, sharingFor, type SharingContext } from '@/lib/pours/pour-sharing';

const BAR = { bar: 'The Rookery', account: { did: 'did:plc:rookery', sharedPours: true } };
const member: SharingContext = { isMember: true, draft: BAR, venue: 'The Rookery', isHomePour: false, drinkSlug: 'negroni', publicFeedDrink: 'negroni' };
const plain: SharingContext = { ...member, draft: undefined, publicFeedDrink: undefined };

describe('who sees a pour', () => {
  it("a guest's pour stays on the device, with no choice", () => {
    const s = sharingFor({ ...member, isMember: false }, { reach: 'bar', publicFeed: true });
    expect(s).toMatchObject({ reaches: [], reach: null, offerPublicFeed: false, crosspost: false, publicFeed: false, shareWithBar: false, audience: 'device' });
  });

  it("a member's pour is in their public log unless they choose their feed too", () => {
    expect(sharingFor(plain, NO_SHARING)).toMatchObject({ reaches: ['account', 'feed'], reach: 'account', crosspost: false, audience: 'account' });
    expect(sharingFor(plain, { ...NO_SHARING, reach: 'feed' })).toMatchObject({ reach: 'feed', crosspost: true, audience: 'feed' });
  });

  it('the bar is a choice when the draft named it, it takes shared pours, and it is still the place', () => {
    expect(sharingFor(member, NO_SHARING)).toMatchObject({ shareableBar: 'The Rookery', reaches: ['account', 'feed', 'bar'] });
    expect(sharingFor({ ...member, venue: '  The Rookery ' }, NO_SHARING).shareableBar).toBe('The Rookery');
    for (const ctx of [
      { ...member, venue: 'Elsewhere' },
      { ...member, isHomePour: true },
      { ...member, draft: { ...BAR, account: { did: 'did:plc:rookery', sharedPours: false } } },
    ]) {
      expect(sharingFor(ctx, NO_SHARING)).toMatchObject({ shareableBar: null, reaches: ['account', 'feed'] });
    }
  });

  it('the bar only: not your log, not your feed, not the public feed', () => {
    const s = sharingFor(member, { reach: 'bar', publicFeed: true });
    expect(s).toMatchObject({ reach: 'bar', shareWithBar: true, crosspost: false, offerPublicFeed: false, publicFeed: false, audience: 'bar' });
  });

  it('a bar that stopped being the place falls back to your public log', () => {
    expect(sharingFor({ ...member, venue: 'Elsewhere' }, { ...NO_SHARING, reach: 'bar' })).toMatchObject({ reach: 'account', shareWithBar: false, audience: 'account' });
  });

  it('the public feed is offered only for the drink its pilot runs for, beside the log or the feed', () => {
    expect(sharingFor(member, NO_SHARING).offerPublicFeed).toBe(true);
    expect(sharingFor({ ...member, drinkSlug: 'daiquiri' }, NO_SHARING).offerPublicFeed).toBe(false);
    expect(sharingFor({ ...member, drinkSlug: null }, { ...NO_SHARING, publicFeed: true })).toMatchObject({ publicFeed: false, audience: 'account' });
    expect(sharingFor(member, { ...NO_SHARING, publicFeed: true }).audience).toBe('public-feed');
    // Both: the line says both, not only the feed.
    expect(sharingFor(member, { reach: 'feed', publicFeed: true }).audience).toBe('feed-and-public-feed');
  });
});

describe('choosing', () => {
  it('the bar only takes the public feed off; the log or the feed keeps it', () => {
    expect(chooseReach({ reach: 'feed', publicFeed: true }, 'bar')).toEqual({ reach: 'bar', publicFeed: false });
    expect(chooseReach({ reach: 'account', publicFeed: true }, 'feed')).toEqual({ reach: 'feed', publicFeed: true });
  });

  it('a new drink, place or at home asks the public feed again, and keeps who sees it', () => {
    expect(contextChanged({ reach: 'feed', publicFeed: true })).toEqual({ reach: 'feed', publicFeed: false });
    const unchanged = { ...NO_SHARING, reach: 'feed' as const };
    expect(contextChanged(unchanged)).toBe(unchanged);
  });
});
