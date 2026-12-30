import type { AskedIntensity, BaseSpirit, Glassware, GlmsAnchor } from '../atproto/vocab';
import type { RatingSource } from '../palate/ratings';

/** Discovery quiz, reveal, pour logging form, and post-pour moved reveal copy. */


/** The rating sheet, over Compass or Your map: one pour, rated, and what it did to the map. */
export const ratePage = {
  title: 'Rate a drink',
  heading: 'How was it?',
  /** For a screen reader: what the sheet that just opened is for. */
  description: 'Say how it was, and see what it does to your map.',
} as const;

/** The quiz's own chrome. The questions themselves live in discovery-questions.ts. */
export const quiz = {
  back: 'Back',
  backLabel: 'Back to the previous question',
  skip: 'Skip',
  skipLabel: 'Skip the questions and go to the map',
  /** On a second visit, once something is answered: stop here, and keep it. */
  done: 'Done',
  doneLabel: 'Stop here and keep these answers',
  /** "3 of about 8" — honest, because the selector is adaptive. */
  countJoiner: 'of about',
  /** A second visit asks a set number. */
  countJoinerExact: 'of',
  /** The next question did not arrive; the answer just given is held. */
  stalled: 'Couldn’t get the next question. Your answers are still here.',
  tryAgain: 'Try again',
  /** The small chart over the running foot: where the answers so far put you, and how surely. */
  /** Over a line of taste science, about the question before (`taste-notes.ts`). */
  noteLabel: 'About your last question',
  narrowing: 'On the map: where your answers point so far',
  adding: 'On the map: your taste, as these answers change it',
} as const;

/** After a second visit's answers: what they did to your map. */
export const answered = {
  eyebrow: 'More answers',
  mostOfAll: (names: readonly string[]) => `${names.length > 1 ? 'Most of all ' : ''}${new Intl.ListFormat('en-US').format(names)}.`,
  held: 'These answers fit what your map already said.',
  onward: 'See my taste map',
  more: 'Answer a few more',
} as const;

/** The questions' page, for someone who has answered them all. */
export const allAnswered = {
  title: 'No questions left',
  body: 'You’ve answered every one. Rating drinks you know tells your map more now.',
} as const;

/** The reveal: the one screen where the product says who you are. */
export const reveal = {
  eyebrow: 'Your coordinate lands in',
  continue: 'See my taste map',
  retake: 'Not you? Retake the questions',
  saving: 'Saving your quiz to your account…',
  saved: 'Quiz saved to your account.',
  queued: 'Quiz saved on this device, but not yet on your account.',
  notKept: 'Could not save your quiz. Keep this page open and try again.',
  answersNotSaved: 'Could not save your quiz answers.',
  retry: 'Retry quiz save',
} as const;

/** After a pour is logged: what it did to your map, shown every time. */
export const moved = {
  eyebrow: 'Logged',
  /** How many other drinks went the same way as the one rated. */
  title: (n: number, way: 'rose' | 'fell') => `${n} ${n === 1 ? 'drink' : 'drinks'} ${way}`,
  /** The drinks that moved the most, at most three. */
  mostOfAll: (names: readonly string[]) =>
    `${names.length > 1 ? 'Most of all ' : ''}${new Intl.ListFormat('en-US').format(names)}, near it on your map.`,
  /** Liked, but less than the ground there: the drinks near it fall. */
  hadHigher: 'You liked it, but your map had it higher still, so the drinks near it came down.',
  hadLower: 'You didn’t like it, but your map had it lower still, so the drinks near it came up.',
  /** No other drink moved enough to count: the map had it about there, or little sits near it. */
  heldTitle: 'Held.',
  held: 'It wasn’t enough to move the other drinks on your map.',
  plainTitle: 'Logged.',
  unlisted: (name: string) => `${name} is not on the map yet, so the drinks around it stayed put.`,
  /** The ground did not take it in: a pour shared only with a bar. */
  unread: 'It’s saved, but it isn’t one of the ratings your map is drawn from.',
  clear: (now: number, before: number) => `${now}% of your map is filled in, up from ${before}%.`,
  rankOnMenu: (n: number) => `Now No. ${n} on your menu`,
  offMenu: 'Not on your menu',
  newOnMenu: 'New on your menu',
  back: 'Done',
  yours: 'See your pours',
} as const;

/**
 * The one pour form and the one ledger. Ratings are the 9-point hedonic scale the pour
 * record stores (app.cotidal.pour), so what you tap is what is written.
 */
export const pour = {
  drinkLabel: 'What you’re drinking',
  drinkPlaceholder: 'A drink on the map, or anything else',
  unlisted: (name: string) =>
    `${name} is not on the map yet. The pour goes in your log, but it cannot move your coordinate.`,
  producerLabel: 'Who makes it',
  producerPlaceholder: 'The cidery, brewery or winery',
  suggestionsLabel: 'From your menu',
  nearLabel: 'Close to you',
  whereLabel: 'Where',
  atBar: 'At a bar',
  atHome: 'At home',
  barLabel: 'Bar name',
  barPlaceholder: 'Attaboy, Dante, your local',
  recentLabel: 'Recently',
  ratingLabel: 'How much did you like it?',
  feltLabel: 'What did you notice?',
  mouthDryness: 'Did it leave your mouth feeling dry?',
  mouthDrynessChoices: { 0: 'Not at all', 6: 'A little', 17: 'Somewhat', 35: 'Strongly' },
  deviceAudience: 'This pour stays on this device while you’re signed out.',
  accountAudience: 'This pour is a public record in your account. It won’t post to your feed.',
  feedAudience: 'This pour is a public record and will also be posted to your Bluesky feed.',
  feedAndPublicFeedAudience: 'This pour is a public record, will also be posted to your Bluesky feed, and Cotidal can feature the rating.',
  barAudience: (bar: string) => `This pour goes to ${bar} only, not to your public log or feed. It can still change your taste map.`,
  /** Index 0 is 1 on the scale. */
  hedonic: [
    'Didn’t like it at all',
    'Not for me',
    'Didn’t work',
    'Not quite',
    'Fine',
    'Good',
    'Liked it',
    'Really liked it',
    'A favorite',
  ],
  /** Taking one pour off your log. */
  remove: {
    label: (drink: string, when: string) => `Remove ${drink}, ${when}`,
    device: 'It comes off this device, and your map goes back to how it was without it. This can’t be undone.',
    account: 'It is deleted from your account, and your map goes back to how it was without it. This can’t be undone. If you posted it to Bluesky, that post stays.',
    cta: 'Remove this pour',
    done: 'Removed. Your map no longer counts it.',
    /** Removed, but the coordinate could not be worked out again without it (`withoutPours`). */
    stayed: 'Removed. Your coordinate stays where it was.',
    gone: 'That one is already off your log.',
    failed: 'That could not be removed. Try again.',
  },
  scoreOf: (n: number) => `${n} of 9`,
  deviationsLabel: 'What was off',
  optional: 'optional',
  deviations: {
    'too-sweet': 'Too sweet',
    'not-sweet-enough': 'Not sweet enough',
    'too-sour': 'Too sour',
    'not-sour-enough': 'Not sour enough',
    'too-bitter': 'Too bitter',
    'too-smoky': 'Too smoky',
    'too-anise': 'Too much anise (licorice)',
    'too-rich': 'Too rich',
    'too-crisp': 'Too dry',
    'too-flat': 'Too flat',
    'too-fizzy': 'Too fizzy',
  },
  noteLabel: 'Put it in your own words',
  notePlaceholder: 'What did it feel or taste like?',
  moreDetail: 'More detail',
  spiritLabel: 'Base spirit',
  glassLabel: 'Glass',
  garnishLabel: 'Garnish',
  garnishPlaceholder: 'Orange peel, brandied cherry',
  /** The select's empty choice: nothing is recorded until something is picked. */
  notSet: '—',
  /** Base spirits by stored id (`BASE_SPIRITS` in vocab.ts). */
  spirits: {
    bourbon: 'Bourbon',
    rye: 'Rye',
    scotch: 'Scotch',
    gin: 'Gin',
    rum: 'Rum',
    tequila: 'Tequila',
    mezcal: 'Mezcal',
    vodka: 'Vodka',
    brandy: 'Cognac / Brandy',
    amaro: 'Amaro / Aperitif',
    'non-alcoholic': 'Non-alcoholic',
  } satisfies Record<BaseSpirit, string>,
  /** Glasses by stored id (`GLASSWARE` in vocab.ts). */
  glasses: {
    coupe: 'Coupe',
    'nick-and-nora': 'Nick & Nora',
    rocks: 'Rocks',
    highball: 'Highball',
    martini: 'Martini',
    'tiki-mug': 'Tiki mug',
  } satisfies Record<Glassware, string>,
  intensityLabel: 'How strong it tasted',
  intensityHint: 'Only the ones you move are kept.',
  intensities: {
    sweetness: 'Sweet',
    sourness: 'Sour',
    bitterness: 'Bitter',
    alcoholHeat: 'Alcohol heat',
  } satisfies Record<AskedIntensity, string>,
  notRated: 'Not rated',
  /** Below the scale's first anchor. */
  glmsNone: 'None',
  /** The gLMS anchors (`GLMS_ANCHORS` in vocab.ts), as the scale words them. */
  glms: {
    'barely-detectable': 'Barely detectable',
    weak: 'Weak',
    moderate: 'Moderate',
    strong: 'Strong',
    'very-strong': 'Very strong',
    'strongest-imaginable': 'Strongest imaginable',
  } satisfies Record<GlmsAnchor, string>,
  cataLabel: 'Other things you noticed',
  /**
   * Check-all-that-apply aroma and flavor notes, by the id a pour stores
   * (`CATA` in records.ts). Reword a label freely; never rename a key.
   */
  cata: {
    'bright-citrus': 'Bright citrus',
    'lime-peel': 'Lime peel',
    'stone-fruit': 'Stone fruit',
    'dark-cherry': 'Dark cherry',
    'campfire-smoke': 'Campfire smoke',
    'botanical-herb': 'Botanical herb',
    'baking-spice': 'Baking spice',
    'toasted-oak': 'Toasted oak',
    'floral-blossom': 'Floral blossom',
    'bittersweet-cocoa': 'Bittersweet cocoa',
    'briny-mineral': 'Briny mineral',
    'rich-velvet-body': 'Rich velvet body',
  },
  reachLabel: 'Who sees it',
  reach: {
    account: 'Your public log',
    feed: 'Also your Bluesky feed',
  },
  reachBar: (bar: string) => `${bar} only`,
  publicFeedChoice: 'Show this rating in Cotidal’s public drink feed',
  publicFeedAudience: 'Cotidal can show your handle, rating and the day on the drink page and, if it matches, the participating bar’s page. Your notes and precise location won’t appear in those feeds.',
  publicFeedRepo: 'This pour is saved as a public record in your account. Cotidal can feature the rating; this does not post to Bluesky.',
  publicFeedSubmit: 'Log and post rating',
  publicFeedUnavailable: 'This rating can’t be posted to the Cotidal feed. Uncheck the feed option to log it without posting.',
  publicFeedSaved: 'Rating saved with Cotidal feed sharing on.',
  publicFeedLink: 'See recent public pours',
  /** Offered only at a bar that has opened its space (docs/data-model.md, Bars as spaces). */
  submit: 'Log it',
  submitting: 'Saving…',
  crosspostFailed: 'Your rating saved, but it did not post to Bluesky.',
  crosspostPermission: 'Your rating saved, but Cotidal cannot post to Bluesky yet.',
  crosspostSettings: 'Allow posting',
  needDrink: 'Name the drink first.',
  needBar: 'Name the bar, or choose “At home”.',
  needRating: 'Tap how much you liked it first.',
  /** Shown where a rating would be until one is tapped, on a drafted pour. */
  tapRating: 'Tap one',
  draftNote:
    'Check the details and choose how much you liked it. Nothing is saved until you log it.',
  failed: 'That pour did not save. Try again.',
  home: 'Home',
} as const;

/**
 * Rating a drink from memory, beside rating one you just had. Said plainly
 * that it counts for less: how much less is `RATING_SD` (ratings.ts).
 */
export const recollection = {
  sourceLabel: 'Now, or from memory',
  sources: { pour: 'Having it now', memory: 'From memory' } satisfies Record<RatingSource, string>,
  weight: 'How you remember it counts, but less than a rating with the drink in hand.',
  deviceAudience: 'This rating stays on this device while you’re signed out.',
  accountAudience: 'This rating is a public record in your account. It won’t post to your feed.',
  /** On a drink's card, beside your last pour. */
  lastLabel: 'From memory',
  /** After one is saved, around what it did to the map (`rememberedLine`). There is no reveal: the drink stays open. */
  noted: 'Noted.',
  again: 'Rate it again next time you have one: that rating will count for more.',
  /** Taking one off the list. */
  remove: {
    label: (drink: string) => `Remove ${drink}, rated from memory`,
    device: 'It comes off this device, and your map no longer counts it. This can’t be undone.',
    account: 'It is deleted from your account, and your map no longer counts it. This can’t be undone.',
    cta: 'Remove this rating',
  },
  listTitle: 'From memory',
  listNote: 'These count for less than your pours. Rate one when you next have it, and that rating counts for more.',
} as const;

/** Drinks you already know: several rated from memory at once, from the map after the questions or from the foot of its list. */
export const known = {
  title: 'Drinks you already know',
  body: 'Tap one you’ve had and score it from memory. A couple is plenty to start.',
  /** On the map straight after the questions: under the title, then the main button. */
  invite: 'These come from your answers. Rate a couple of drinks you know to sharpen them.',
  inviteCta: 'Rate a couple of drinks',
  /** In its place when a chat assistant's link listed them. */
  fromChat: 'From your chat. Say how you remember each one, and your map fills in. Nothing is kept until you tap Save.',
  /** The same link, opened with no coordinate yet. */
  placeFirst: (n: number) =>
    `${n === 1 ? 'The drink from your chat is' : `The ${n} drinks from your chat are`} ready to rate. Answer a few quick questions first, so there’s a map to put ${n === 1 ? 'it' : 'them'} on.`,
  more: 'Show more drinks',
  another: 'Had something else? Search for it, or tap it on the map.',
  deviceAudience: 'Your ratings stay on this device while you’re signed out.',
  accountAudience: 'Your ratings are public records in your account. They won’t post to your feed.',
  clearRating: 'Clear this rating',
  /** Never 0%: before the first score it says what one does, not what is missing. */
  clearSoFar: (percent: number) => (percent === 0 ? 'Each score fills in some of your map' : `${percent}% of your map is filled in`),
  save: (n: number) => (n === 1 ? 'Save 1 rating' : `Save ${n} ratings`),
  discard: 'Don’t save',
  /** The way back to it, at the foot of the list. */
  link: 'Rate drinks you know',
} as const;

export const publicPours = {
  drinkTitle: 'Recent public pours',
  venueTitle: 'Recent public pours here',
  lede: 'Individual ratings drinkers chose to share. Not an average or a recommendation.',
  rating: (value: number) => `${value} / 9`,
  ratingLabel: (value: number) => `${value} out of 9`,
  rate: 'Rate this drink',
  report: 'Report this feed',
} as const;
