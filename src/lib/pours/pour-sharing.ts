import type { PourDraft } from './pour-draft';

/**
 * Who a pour is shared with, as the form offers it. A member's pour is a
 * public record in their account, and they may add one of three: their
 * Bluesky feed (`crosspost`), the drink's public feed when the pilot runs for
 * it (`publicFeed`), or the bar they are at, when it takes shared pours
 * (`shareWithBar`: to the bar only, so the other two are off). A guest's pour
 * stays on the device. Consent is given in a context: changing the drink, the
 * place or at home takes the public-feed answer back, to be asked again.
 * `entryFromFields` holds the entry to the same rules.
 */
export interface SharingChoices {
  crosspost: boolean;
  publicFeed: boolean;
  shareWithBar: boolean;
}

export const NO_SHARING: SharingChoices = { crosspost: false, publicFeed: false, shareWithBar: false };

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
  offerCrosspost: boolean;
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
  const shareWithBar = !!shareableBar && choices.shareWithBar;
  const offerCrosspost = isMember && !shareWithBar;
  const offerPublicFeed = isMember && !!ctx.publicFeedDrink && ctx.drinkSlug === ctx.publicFeedDrink && !shareWithBar;
  const crosspost = offerCrosspost && choices.crosspost;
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
  return { shareableBar, offerCrosspost, offerPublicFeed, crosspost, publicFeed, shareWithBar, audience };
}

/** Sharing with the bar sends the pour there only, so it takes the feed and the public feed off. */
export function chooseShareWithBar(choices: SharingChoices, value: boolean): SharingChoices {
  return value ? { ...choices, shareWithBar: true, crosspost: false, publicFeed: false } : { ...choices, shareWithBar: false };
}

/** The drink, the place or at home changed: the public-feed answer was for the old one, so ask again. */
export function contextChanged(choices: SharingChoices): SharingChoices {
  return choices.publicFeed ? { ...choices, publicFeed: false } : choices;
}
