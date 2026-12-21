import type { PourDraft } from './pour-draft';

/**
 * Who a pour is shared with, as the form offers it: one choice of who sees
 * it (`reach`). A member's pour is a public record in their account
 * (`account`), also posted to their Bluesky feed (`feed`), or sent to the bar
 * they are at and nowhere else (`bar`, when the bar takes shared pours). Apart
 * from that, the drink's public feed, while its pilot runs, can feature the
 * rating (`publicFeed`): never for a pour sent to the bar only. A guest's pour
 * stays on the device, with no choice. Consent is given in a context:
 * changing the drink, the place or at home takes the public-feed answer back,
 * to be asked again. `entryFromFields` holds the entry to the same rules.
 */
export type Reach = 'account' | 'feed' | 'bar';

export interface SharingChoices {
  reach: Reach;
  publicFeed: boolean;
}

export const NO_SHARING: SharingChoices = { reach: 'account', publicFeed: false };

export interface SharingContext {
  isMember: boolean;
  /** The pour drafted elsewhere, which names the bar and its account. */
  draft?: Pick<PourDraft, 'bar' | 'account'>;
  /** The place as typed now. */
  venue: string;
  isHomePour: boolean;
  /** The slug of the drink the name matches, if any. */
  drinkSlug: string | null;
  /** The drink the public-feed pilot runs for, if any. */
  publicFeedDrink?: string;
}

/** Who reads the pour, for the line above Log it. */
export type Audience = 'device' | 'account' | 'feed' | 'public-feed' | 'feed-and-public-feed' | 'bar';

export interface Sharing {
  /** The bar the pour can go to: the one the draft named, taking shared pours, and still the place. */
  shareableBar: string | null;
  /** The reaches offered, in order; none for a guest. */
  reaches: Reach[];
  /** The reach chosen, as it counts: a bar that is no longer the place is your account. */
  reach: Reach | null;
  offerPublicFeed: boolean;
  /** The choices as they count, each only where it is offered. */
  crosspost: boolean;
  publicFeed: boolean;
  shareWithBar: boolean;
  audience: Audience;
}

export function sharingFor(ctx: SharingContext, choices: SharingChoices): Sharing {
  const { isMember, draft } = ctx;
  const shareableBar =
    isMember && !ctx.isHomePour && draft?.account?.sharedPours && draft.bar && draft.bar === ctx.venue.trim() ? draft.bar : null;
  const reaches: Reach[] = !isMember ? [] : shareableBar ? ['account', 'feed', 'bar'] : ['account', 'feed'];
  const reach = !isMember ? null : reaches.includes(choices.reach) ? choices.reach : 'account';
  const shareWithBar = reach === 'bar';
  const crosspost = reach === 'feed';
  const offerPublicFeed = isMember && !!ctx.publicFeedDrink && ctx.drinkSlug === ctx.publicFeedDrink && !shareWithBar;
  const publicFeed = offerPublicFeed && choices.publicFeed;
  const audience: Audience = !isMember
    ? 'device'
    : shareWithBar
      ? 'bar'
      : crosspost && publicFeed
        ? 'feed-and-public-feed'
        : crosspost
          ? 'feed'
          : publicFeed
            ? 'public-feed'
            : 'account';
  return { shareableBar, reaches, reach, offerPublicFeed, crosspost, publicFeed, shareWithBar, audience };
}

/** Choose who sees the pour. The bar only means the bar only, so it takes the public feed off too. */
export function chooseReach(choices: SharingChoices, reach: Reach): SharingChoices {
  return reach === 'bar' ? { reach, publicFeed: false } : { ...choices, reach };
}

/** The drink, the place or at home changed: the public-feed answer was for the old one, so ask again. */
export function contextChanged(choices: SharingChoices): SharingChoices {
  return choices.publicFeed ? { ...choices, publicFeed: false } : choices;
}
