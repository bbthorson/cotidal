import { describe, expect, it } from 'vitest';
import { chooseShareWithBar, contextChanged, NO_SHARING, sharingFor, type SharingContext } from '@/lib/pours/pour-sharing';

const BAR = { bar: 'The Rookery', account: { did: 'did:plc:rookery', sharedPours: true } };
const member: SharingContext = { isMember: true, draft: BAR, venue: 'The Rookery', isHomePour: false, drinkSlug: 'negroni', publicFeedDrink: 'negroni' };
const all = { crosspost: true, publicFeed: true, shareWithBar: true };

describe('who a pour is shared with', () => {
  it("a guest's pour stays on the device, whatever was ticked", () => {
    const s = sharingFor({ ...member, isMember: false }, all);
    expect(s).toMatchObject({ shareableBar: null, offerCrosspost: false, offerPublicFeed: false, crosspost: false, publicFeed: false, shareWithBar: false, audience: 'device' });
  });

  it("a member's pour is a record in their account, offered to their feed", () => {
    const s = sharingFor({ ...member, draft: undefined, publicFeedDrink: undefined }, NO_SHARING);
    expect(s).toMatchObject({ shareableBar: null, offerCrosspost: true, offerPublicFeed: false, audience: 'account' });
    expect(sharingFor({ ...member, draft: undefined }, { ...NO_SHARING, crosspost: true }).audience).toBe('feed');
  });

  it('the public feed is offered only for the drink its pilot runs for', () => {
    expect(sharingFor(member, NO_SHARING).offerPublicFeed).toBe(true);
    expect(sharingFor({ ...member, drinkSlug: 'daiquiri' }, NO_SHARING).offerPublicFeed).toBe(false);
    expect(sharingFor({ ...member, drinkSlug: null }, { ...NO_SHARING, publicFeed: true })).toMatchObject({ publicFeed: false, audience: 'account' });
    expect(sharingFor(member, { ...NO_SHARING, publicFeed: true }).audience).toBe('public-feed');
    // Both: the line says both, not only the feed.
    expect(sharingFor({ ...member, draft: undefined }, { ...NO_SHARING, crosspost: true, publicFeed: true }).audience).toBe('feed-and-public-feed');
  });

  it('the bar is offered when the draft named it, it takes shared pours, and it is still the place', () => {
    expect(sharingFor(member, NO_SHARING).shareableBar).toBe('The Rookery');
    expect(sharingFor({ ...member, venue: '  The Rookery ' }, NO_SHARING).shareableBar).toBe('The Rookery');
    expect(sharingFor({ ...member, venue: 'Elsewhere' }, NO_SHARING).shareableBar).toBeNull();
    expect(sharingFor({ ...member, isHomePour: true }, NO_SHARING).shareableBar).toBeNull();
    expect(sharingFor({ ...member, draft: { ...BAR, account: { did: 'did:plc:rookery', sharedPours: false } } }, NO_SHARING).shareableBar).toBeNull();
  });

  it('shared with the bar, it goes there only: the feed and the public feed are neither offered nor counted', () => {
    const s = sharingFor(member, all);
    expect(s).toMatchObject({ shareWithBar: true, offerCrosspost: false, offerPublicFeed: false, crosspost: false, publicFeed: false, audience: 'bar' });
  });

  it('a bar that stopped being the place takes nothing with it', () => {
    const s = sharingFor({ ...member, venue: 'Elsewhere' }, { ...NO_SHARING, shareWithBar: true });
    expect(s).toMatchObject({ shareWithBar: false, offerCrosspost: true, audience: 'account' });
  });
});

describe('choosing', () => {
  it('sharing with the bar takes the feed and the public feed off; not sharing leaves them', () => {
    expect(chooseShareWithBar({ crosspost: true, publicFeed: true, shareWithBar: false }, true)).toEqual({ crosspost: false, publicFeed: false, shareWithBar: true });
    expect(chooseShareWithBar({ crosspost: true, publicFeed: false, shareWithBar: true }, false)).toEqual({ crosspost: true, publicFeed: false, shareWithBar: false });
  });

  it('a new drink, place or at home asks the public feed again, and keeps the rest', () => {
    expect(contextChanged({ crosspost: true, publicFeed: true, shareWithBar: false })).toEqual({ crosspost: true, publicFeed: false, shareWithBar: false });
    const unchanged = { ...NO_SHARING, crosspost: true };
    expect(contextChanged(unchanged)).toBe(unchanged);
  });
});
