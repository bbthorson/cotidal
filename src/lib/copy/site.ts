import { pour } from './pours';

/** Site chrome, landing page, how-it-works, sharing, and global status/error copy. */


export const site = {
  name: 'Cotidal',
  tagline: 'Every palate has a coordinate.',
  description:
    'Find where your taste sits on the map, and what to drink next.',
} as const;

export const nav = {
  skipToContent: 'Skip to content',
  signIn: 'Sign in',
  map: 'Map',
  bars: 'For bars',
  howItWorks: 'How it works',
} as const;

export const hero = {
  headline: 'Find your drink',
  headlineAccent: 'on any menu.',
  body: 'Say which flavors you like, rate what you drink, and Cotidal reads the menu by your taste.',
  /** The one action: the problem first, on a made-up bar's menu (`/how-it-works`). */
  cta: 'See how it works',
  /** For someone with a menu in front of them. */
  realMenu: 'Use a real menu',
  /** For someone who would rather see it first: the map, with no questions. */
  lookAround: 'Look around the map',
  /** On the map: whose taste that is. */
  sampleLabel: 'A sample palate',
  /** Then signing in, for someone who has a map on another device. */
  signInTitle: 'Already have a map?',
  signInBody: 'Sign in with Bluesky and it comes with you: your coordinate and your pours are kept in your own account.',
} as const;

/** How it works (`/how-it-works`): a made-up bar's menu as a bar prints it, then what we do about it. */
export const howPage = {
  title: 'Which of these would you like?',
  line: 'A menu says what’s in a drink, not how it tastes.',
  /** Over the menu, so nobody takes the bar for a real one. */
  madeUp: 'A made-up bar',
  /** Under the menu: what the button does, and the cost. */
  offer: 'Answer two questions about flavor and read the same menu on Cotidal. No account needed.',
  cta: 'Answer two questions',
  /** The button, to someone who has a map already. */
  memberCta: 'Open your map',
  /** Taste science (`taste-notes.ts`), all of it, and the papers it is from. */
  scienceTitle: 'Why a menu is hard to read',
  scienceLine: 'What’s in a drink is only part of how it tastes.',
  scienceSources: 'Where this comes from',
  stepsTitle: 'What Cotidal does',
  /** How it works in three steps, for someone deciding whether to start; the whole account (`howItWorks`) is folded beneath. */
  steps: [
    { title: 'Answer a few questions', body: 'About what you reach for, and whether you avoid smoke, bitterness or anise (licorice). They put a point on the map.' },
    { title: 'Show it a menu', body: 'Type or paste a drink menu. It ranks the drinks by your own answers and ratings.' },
    { title: 'Rate what you drink', body: 'Each drink you rate raises or lowers the ground around it on your map, and your menu follows.' },
  ],
  /** The trust line under the steps: what moves your point, and what never does. Said in full in `howItWorks`, What it doesn’t use. */
  noModel: 'Only your answers and ratings move your point. No AI model places or moves it.',
  /** The fold over the whole account (`howItWorks`): open, it is every rule as the code keeps it. */
  wholeAccount: 'How your answers and ratings count',
} as const;

/** The sign-in page's sections (`/sign-in`). */
export const sections = {
  principles: 'Whose log it is',
  connect: 'Sign in',
  whatItKeeps: 'What signing in keeps',
} as const;

export const principles = [
  {
    icon: 'book',
    title: 'A dated log, signed by you',
    body:
      'Every pour you log is a dated entry, signed by you: where you were, what it was, whether it landed. Nobody is scoring your bar tab or ranking your taste.',
  },
  {
    icon: 'lock',
    title: 'Kept in your own account',
    body:
      'Sign in and your coordinate, the answers behind it and every pour are saved to your own Bluesky account, not to us. They’re public there, and they’re yours. Nothing appears in your Bluesky feed unless you share it. If this app disappears tomorrow, your log stays with you.',
  },
  {
    icon: 'compass',
    title: 'An open record',
    body:
      'Your coordinate is saved in an open format, the way a blog has a feed. Any app built on the same protocol as Bluesky can read it, not only this one.',
  },
] as const;

/**
 * How it works, in full, folded at the foot of its page (`/how-it-works`): how answers and ratings place and move a coordinate, said
 * as the code does it today (docs/brand.md, Claims). Every number here is a
 * constant in belief-state.ts or palate-state.ts, and
 * tests/unit/how-it-works.test.ts holds the two equal. Never the code's words:
 * no calibration, no latent, no triangulation.
 */
export const howItWorks = {
  lede:
    'Your coordinate comes from two things only: the answers you give and the drinks you rate. This is how each one counts, and where it is kept.',
  sections: [
    {
      id: 'questions',
      title: 'The questions',
      paragraphs: [
        'Everyone starts with the same 2 questions: a flavor you’d reach for, and one you’d send back. After those, each question is chosen to tell us the most about where you sit, or to settle whether you avoid smoke, bitterness or anise (licorice).',
        'Over a drink menu, those 2 are enough for a first guess at it, and it says it is one. Go on from there and your answers still count.',
        'Otherwise the questions stop once both directions on the chart are sure enough and those three aversions are settled: never fewer than 4, never more than 8.',
        'Each answer is weighed against every point on the chart: how likely is someone sitting there to pick what you picked? Your point is where all your answers agree best. The order makes no difference.',
        'People don’t answer like machines, so the chart also estimates how steady your answers are. When answers disagree, your point stays unsure rather than settling confidently halfway between them.',
      ],
    },
    {
      id: 'sure',
      title: 'How sure it is',
      paragraphs: [
        'The questions settle how sure your point is, as well as where it is. A point placed firmly moves less with your first ratings than one left loose.',
      ],
    },
    {
      id: 'ratings',
      title: 'Rating a drink',
      paragraphs: [
        'You rate a drink from 1 to 9. A 7 or higher pulls your point toward that drink, a 3 or lower pushes it away, and anything in between leaves it where it is.',
        'Each step shrinks as your point grows surer, so your hundredth rating moves it less than your first. One drink never moves your point more than a tenth of the way across the chart.',
        '“What was off” adds a fixed nudge: too sweet moves you toward savory, too rich toward crisp. Too smoky, too bitter or too much anise marks a flavor you avoid, and those drinks leave your menu.',
        'You can also rate a drink from memory. Its score shapes your menu like any other, but counts for less than one you give when you’ve just had the drink, and it leaves your point where it is. Rate that drink again when you next have it, and the new rating counts for more.',
        'A drink not on the map has no place to pull toward, so only “what was off” counts for it.',
      ],
    },
    {
      id: 'menu',
      title: 'Your menu',
      paragraphs: [
        'Your menu ranks drinks by your own ratings of the drinks around them. Near drinks you rated high, a drink comes up; near drinks you rated low, it goes down. Where you haven’t rated anything nearby, your answers decide: the closer a drink sits to where they put you, the higher it comes.',
        'You can like more than one part of the map. Ratings in two places make two places your menu reaches for, rather than a point halfway between them.',
        'A rating says most about the drink itself and less about its neighbors. It says less again about a different kind of drink: a cocktail you loved says less about the wine beside it than about the cocktail beside it.',
        'Only among drinks that stand about level do the kinds of drink your answers point to decide the order. Each drink on your menu says which of your ratings put it there.',
        'Anything you rated 3 or less last time comes off your menu, and so does any drink with a flavor you avoid.',
      ],
    },
    {
      id: 'unseen',
      title: 'What the chart doesn’t show',
      paragraphs: [
        'Each rating of a drink on the map also updates three readings that aren’t drawn on the chart: how you take bitterness, structure and complexity. They are saved with your coordinate and refine how your menu ranks drinks as your pours add up.',
      ],
    },
    {
      id: 'kept',
      title: 'What is kept, and where',
      paragraphs: [
        'Before you sign in, your coordinate, answers and ratings are kept only on this device — and come with you when you sign in.',
        'While you answer the questions, your answers go to Cotidal to choose the next one and place your point. Cotidal doesn’t keep them.',
        'Once you sign in, your coordinate, every answer as you gave it and every drink you rate, from memory or not, are saved to your own Bluesky account. They’re public there, and they’re yours. Nothing appears in your Bluesky feed unless you share it. You can answer more questions any time: they add to the ones before. Retaking them starts a new set beside the old one.',
        'Signing out clears your coordinate from this device. It stays in your account.',
      ],
    },
    {
      id: 'not',
      title: 'What it doesn’t use',
      paragraphs: [
        'Only your answers and ratings move your point: not the season, the hour, the weather or what other people rate. No AI model places or moves it.',
      ],
    },
  ],
  laterTitle: 'How far to trust it',
  later: [
    'Today, how much each answer counts was set by testing the questions against simulated answers, not real ones.',
    'Later: checking saved answers against how people later rated drinks, to refine which questions work and how much each should count.',
  ],
} as const;

/** A page that is not there (`src/pages/404.astro`). */
export const notFound = {
  title: 'Nothing charted here.',
  lede: 'That address does not lead to a page. The link may be old, or mistyped.',
  cta: 'Find your coordinate',
  drinks: 'Every drink is on the map',
} as const;

/**
 * Posts written to the member's own Bluesky feed, at their request. Each is
 * followed by a link to their public map.
 */
export const feedPost = {
  palate: (region: string, topDrink: string) =>
    `My palate lands in ${region} on Cotidal, and my top match is ${topDrink}. See how far yours is from mine:`,
  /** A menu photo's words, filled in for the photographer to change. */
  menuPhoto: (bar: string) => `The menu at ${bar}`,
  /** The photo, read aloud: what was read off it. */
  menuPhotoAlt: (bar: string, drinks: readonly string[]) =>
    drinks.length > 0 ? `Photo of the menu at ${bar}. It lists ${drinks.join(', ')}.` : `Photo of the menu at ${bar}.`,
  /** In the pour form's own words: the hedonic label and its point on the 9-point scale. */
  pour: (drink: string, where: { atHome: boolean; venue: string | null }, hedonic: number) =>
    `${drink}${where.atHome ? ', poured at home' : where.venue ? ` at ${where.venue}` : ''}: ${pour.hedonic[hedonic - 1]} (${pour.scoreOf(hedonic)}). Logged on Cotidal:`,
} as const;

/**
 * The share cards: the image a link to `/`, a region, or someone's map
 * unfurls into (`src/pages/share/[card].astro`, `npm run images`). Alt text is
 * read aloud where the card is shown, so it says what is drawn.
 */
export const share = {
  headline: 'Every palate has',
  headlineAccent: 'a coordinate.',
  siteAlt: 'The cotidal chart: four lines from a center point, one band filled, a coordinate inside it.',
  regionAlt: (name: string) => `The cotidal chart with ${name} filled.`,
} as const;

export const coaster = {
  prototype: {
    pageTitle: 'Personal coaster prototype | Cotidal',
    title: 'Personal coaster prototype',
    status: 'Work in progress. Sample link and illustrative taste only. Not ready for print or launch.',
    chartTitle: 'Square taste chart QR code with a whale’s tail and waves',
    chartDescription: 'A chart cross and four edge labels frame the mosaic. A rust patch shows a sample taste area. The code points to example.com, not a real account.',
    axis: { sweet: 'SWEET', savory: 'SAVORY', rich: 'RICH', crisp: 'CRISP' },
    beforeLaunch: 'Before launch: verify the real owner map and permanent profile URL, then scan a physical proof on iPhone and Android in bar lighting.',
  },
} as const;

/** Labels read only by assistive technology. */
export const a11y = {
  mainNav: 'Main navigation',
  accountMenu: 'Account menu',
  breadcrumb: 'Breadcrumb',
  progress: 'Progress',
  loading: 'Loading',
  answerOptions: 'Answer options',
} as const;

/**
 * What the app's own requests answer when they fail. Shown to people, so
 * they are interface copy; the server sends the same words back.
 */
export const apiErrors = {
  notConnected: 'You’re not signed in.',
  accountUnavailable: 'Couldn’t load your account data. Try again.',
  invalidRequest: 'That request was not understood.',
  invalidProfile: 'That coordinate didn’t look right.',
  invalidAnswers: 'Those answers didn’t look right.',
  invalidPoint: 'That location didn’t look right.',
  nearbyBusy: 'Too many searches. Try again in a minute.',
  nearbyUnavailable: 'The search for bars did not answer.',
  invalidPour: 'That pour didn’t look right.',
  unknownAction: 'That request was not understood.',
  publishFailed: 'Couldn’t save your coordinate. Try again.',
  publishAnswersFailed: 'Couldn’t save your answers. Try again.',
  invalidRating: 'That rating didn’t look right.',
  rememberFailed: 'That rating did not save. Try again.',
  logFailed: 'That pour did not save. Try again.',
  /** Sharing with a bar needs the bar named, from its own page. */
  shareNeedsBar: 'Only a pour at a bar that accepts shared pours can be shared with it.',
  /** The member's sign-in doesn't hold the patron space scope. */
  shareNotGranted: 'Sign out and in again to share pours with bars. Nothing was saved.',
  /** The bar's space isn't there (or its host doesn't serve spaces). Never posted publicly instead. */
  photoInvalid: 'That photo or its details didn’t look right. Nothing was posted.',
  photoPostFailed: 'That photo did not post. Try again.',
  photoNotAllowed: 'Cotidal cannot post to Bluesky for you yet. Nothing was posted.',
  shareUnavailable: 'That bar isn’t accepting shared pours right now. Nothing was saved.',
} as const;

export const footer = {
  note: 'Built on AT Protocol',
  drinkResponsibly: 'Drink responsibly',
  /** At the foot of a page, for a reader with no coordinate yet (`MapPage`), on pages whose own action is something else. */
  findYoursLead: 'Your taste isn’t on the map yet.',
  findYoursCta: 'Find your coordinate',
} as const;

export const publicSafety = {
  unidentified: 'AT Protocol account',
  findFollows: 'Find people I follow',
  noFollows: 'No people you follow with public Cotidal maps turned up.',
  report: 'Report this public page',
  venuePreview: (venue: string) => `See ${venue} on Cotidal and explore their public drink menu.`,
} as const;

export const accountRead = {
  signedOut: 'You’ve been signed out.',
  signIn: 'Sign in again',
  unavailable: 'Your ratings didn’t load.',
  retry: 'Try again',
} as const;
