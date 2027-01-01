/** Map screen, compass/menu ranking, drinks, regions, comparisons, and public map copy. */

import type { DrinkRating } from '../palate/ratings';

/** A rating as words need it. Only one from memory says where it came from. */
export type SaidRating = Pick<DrinkRating, 'hedonic'> & Partial<Pick<DrinkRating, 'source'>>;

/** A rating wherever it is given as a reason: "9", or "9, from memory". */
export const ratingWords = ({ hedonic, source }: SaidRating): string => (source === 'memory' ? `${hedonic}, from memory` : String(hedonic));

/**
 * Why a drink stands where it does on a menu, said to or of someone: their
 * rating of it, then the ratings near it, never a predicted score.
 */
const reasonIn =
  (words: { whose: string; gave: string; answers: string }) =>
  (near: readonly (SaidRating & { name: string })[], rated?: SaidRating): string => {
    const nearBy = near.length ? `near ${words.whose} ${near.map((e) => `${e.name} (${ratingWords(e)})`).join(' and ')}` : '';
    if (rated) return [`${words.gave} ${ratingWords(rated)}`, nearBy].filter(Boolean).join(' · ');
    return nearBy ? nearBy[0].toUpperCase() + nearBy.slice(1) : words.answers;
  };

/**
 * Finding something on the map — a drink, a bar — and a bar's menu. The
 * names are Compass's, the screen the map replaced; the words are the map's.
 */
export const compass = {
  /** Before you have a position: the chart, one line, and the one way on. */
  startTitle: 'No position yet',
  startBody: 'Every drink is on the chart. A few questions put you on it too.',
  lookUp: 'or look up a drink',
  menuTitle: 'Your menu',
  menuNote: 'And what put it there',
  /** On a listed drink: one you liked, right by it. */
  like: (name: string) => `Like your ${name}`,
  /** On a listed drink further from your taste, with which way it lies. */
  worthAShot: (way: string) => (way ? `Worth a shot · ${way}` : 'Worth a shot'),
  findYours: 'Find your coordinate',
  searchLabel: 'Search drinks and bars',
  placeholder: 'Negroni, mezcal, Attaboy…',
  mapLabel: 'Bars near you',
  you: 'You',
  showNear: 'Show bars near me',
  nearNote: 'Your approximate location (rounded to ~100 m) goes through Cotidal to OpenStreetMap to find nearby bars. Cotidal keeps none of it.',
  locating: 'Finding bars near you…',
  denied: 'Location is off for this site. Search instead, or turn it on to see bars near you.',
  failed: 'The search for bars did not answer.',
  unlocated: 'Your device could not find where you are.',
  retry: 'Try again',
  noneNear: 'OpenStreetMap has no bars mapped within about a kilometer.',
  nearTitle: 'Near you',
  kinds: { bar: 'Bar', pub: 'Pub', biergarten: 'Beer garden', nightclub: 'Club' },
  pouredHere: (n: number) => (n === 1 ? 'You have poured here once' : `You have poured here ${n} times`),
  pickHere: 'Pick a drink here',
  onOsm: 'On OpenStreetMap',
  drinksTitle: 'Drinks',
  noDrinks: 'No drink on the map by that name or ingredient.',
  rateUnlisted: (name: string) => `Rate ${name} anyway`,
  barsTitle: 'Bars',
  yourBars: 'Your bars',
  barPours: (n: number) => (n === 1 ? '1 pour' : `${n} pours`),
  pickAt: (bar: string) => `Pick a drink at ${bar}`,
  /**
   * A menu on Compass, a bar's or not: what they pour, ranked for you, and
   * the pick kept until it is rated. It orders nothing: Cotidal is not
   * connected to the bar.
   */
  atMenu: {
    /** A menu in hand that names no bar. */
    homeTitle: 'This menu',
    /** The button that starts one: a member's opens the camera, a guest's the form. */
    scan: 'Scan a menu',
    start: 'Add a menu',
    /** On the drink picked here, and the button that rates it. */
    having: 'You’re having this',
    rate: (drink: string) => `Rate ${drink}`,
    resume: 'See picks from this menu',
    bestMatch: 'Best match',
    /** An open drink, for a reader with no taste to rank by. */
    sitsIn: (region: string) => `It sits in ${region}.`,
    noMatches: 'We can’t place anything here yet. Add what’s in the drinks, like “Paper Tiger — mezcal, lime, agave”.',
    noFilterMatches: 'No ranked drinks fit this filter. Clear it to see the full list.',
    photoNeedsAccount: 'Photo scan needs sign-in',
    body: 'No menu yet. Add what they pour and we’ll rank it for you.',
    barLabel: 'Bar name (optional)',
    addLabel: 'A drink on their menu',
    addPlaceholder: 'Last Word, house Negroni…',
    add: 'Add',
    remove: (name: string) => `Remove ${name}`,
    unplaced: 'Not on the map',
    /** What placed a bar's own drink (`placeHouse`), for `estimateNote`. */
    placedBy: {
      ingredients: () => 'placed by its ingredients',
      similar: (names: string[]) => `drinks like ${names.length > 1 ? 'a mix of ' : ''}${names.join(' and ')}`,
      style: (names: string[]) => `drinks like ${names.join(' and ')}`,
    },
    /** Under an open drink, when its place is an estimate, with what placed it. */
    estimateNote: (by: string) => `This one’s not in our library, so its spot is a best guess (${by}).`,
    /** A menu's zero-proof version of a drink we know, so the two are never taken for each other. */
    zeroProofName: (name: string) => `Zero-proof ${name}`,
    zeroProof: 'zero-proof',
    readingDrinks: 'Asking an AI what the drinks we don’t know taste like…',
    pasteToggle: 'Paste a whole menu',
    pasteLabel: 'Menu lines (one drink per line)',
    pastePlaceholder: 'Negroni\nPaper Tiger — mezcal, lime, agave\nLast Word',
    pasteAdd: 'Add menu',
    pasteCancel: 'Cancel',
    nearClassic: (name: string) => `Near ${name}`,
    clashes: (flavours: string[]) => `Has ${flavours.join(' and ')}`,
    scanPhoto: 'Scan a menu photo',
    scanningPhoto: 'Reading menu photo…',
    photoSignInNudge: 'Sign in with Bluesky to scan a menu photo — or paste the menu text above right now.',
    photoSignInAction: 'Sign in with Bluesky',
    photoEmpty: 'Could not read any drinks from that photo. Try pasting the text instead.',
    photoTimedOut: 'Reading that photo took too long. Paste the menu text instead.',
    photoUnavailable: 'Photo reading is unavailable right now. You can still paste the menu.',
    photoPartial: 'The photo scan may have missed part of the menu. Check the list and add anything missing.',
    photoRateLimited: 'You have reached the photo scan limit for now. Paste the menu text instead.',
    /** After a scan: posting the photo, a separate choice from reading it. */
    post: {
      open: 'Post this photo',
      lede: 'The scan stays private. Posting puts the photo on your Bluesky, where anyone can see it.',
      needsBar: 'Type the bar’s name first, so people know whose menu it is.',
      textLabel: 'Your post',
      agree: (bar: string) => `By posting, you let ${bar} show this photo on its Cotidal page.`,
      tagsBar: 'We tag the bar, so it knows.',
      credit: 'Put my name beside it on the bar’s page',
      submit: 'Post to Bluesky',
      posting: 'Posting…',
      cancel: 'Not now',
      done: 'Posted to your Bluesky.',
      see: 'See your post',
      maps: 'Add it to Google Maps too',
      mapsNote: 'Upload it there yourself and it carries your name. If the bar uploads it, it carries the bar’s.',
      allowPosting: 'Allow posting',
    },
    /** The card's button at a bar: the drink whose row is open. */
    pick: (drink: string) => `Pick ${drink}`,
    /** For a guest with no taste yet, over a menu and on the bar's own site. */
    findMine: 'Find my drink',
    /** The two questions asked over a menu, and what they make of it. */
    guess: {
      /** Under the menu's name, before they are asked. */
      offer: 'Two questions, and this menu is ranked for you.',
      sampleOffer: 'A made-up bar’s menu. Two questions rank it for you.',
      /** The made-up bar's menu, ranked. */
      sampleLine: 'A made-up bar’s menu, to try this on.',
      close: 'Not now',
      closeLabel: 'Close the question and read the list',
      eyebrow: 'A first guess, from two answers',
      sampleTitle: (drink: string) => `From this menu, you’d likely reach for ${drink}.`,
      /** What some people avoid, which two answers may not have settled. */
      has: (what: string) => `It has ${what}, if that’s one you avoid.`,
      /** Under the made-up bar's first guess: what its menu didn't say. `tests/unit/sample-bar.test.ts` holds it true. */
      sampleSurprise: 'Quiet Hours is bitter and savory. Small Hours is close to dessert. Their names don’t say so.',
      /** How a drink tastes, in the axes' words, to someone who has just met them: "Rich and very savory". */
      tastes: (x: { word: 'rich' | 'crisp'; very: boolean } | null, y: { word: 'sweet' | 'savory'; very: boolean } | null) => {
        const words = [x, y].flatMap((lean) => (lean ? [`${lean.very ? 'very ' : ''}${taste.axis[lean.word]}`] : []));
        const said = words.join(' and ') || taste.middle;
        return said.charAt(0).toUpperCase() + said.slice(1);
      },
      whyHard: 'Why a menu is hard to read',
      realMenu: 'Use a real menu',
      keepBuilding: 'Keep building my map',
      /** To a guest, once something is picked. */
      keep: 'Sign in to keep your taste for next time',
    },
    /** An open row's way to the drink's own card. */
    about: (name: string) => `About the ${name}`,
    aboutBrand: (brand: string) => `About ${brand}`,
    /** Putting a menu in, out of the way of reading one. The second is for a menu the bar put up itself. */
    edit: 'Edit this menu',
    missing: 'Something missing?',
    editDone: 'Done',
    drinkRose: (name: string, rank: number) => `${name} rose to No. ${rank} after your pour.`,
    reranked: 'Re-ranked after your pour.',
  },
} as const;

/** Asking the search for a drink in your own words, and what was made of them. */
export const asking = {
  action: (words: string) => `Ask for “${words}”`,
  note: 'An AI reads your words. Your map picks the drinks.',
  waiting: 'Asking an AI what you mean…',
  failed: 'That did not go through. Try again in a minute.',
  signIn: 'Sign in to ask in your own words',
  signInNote: '“Not too sweet, a little smoky”, and your map finds what fits.',
  readAs: (line: string) => `Looking for: ${line}`,
  nothingRead: 'Nothing there says what kind of drink. Try “light and not too sweet”.',
  noneFit: 'No drink here fits all of that.',
  like: (name: string) => `Like a ${name}`,
  sweetness: { sweeter: 'Sweet', drier: 'Not sweet' },
  weight: { crisper: 'Light and crisp', richer: 'Rich' },
  has: { smoky: 'Smoky', bitter: 'Bitter', anise: 'Anise' },
  hasNot: { smoky: 'Not smoky', bitter: 'Not bitter', anise: 'No anise' },
  wine: { red: 'Red wine', white: 'White wine', rose: 'Rosé', orange: 'Orange wine', sparkling: 'Sparkling wine', fortified: 'Fortified wine', dessert: 'Dessert wine' },
  with: (what: string) => `With ${what}`,
  without: (what: string) => `No ${what}`,
  /** What we do not know about a drink, and who does. */
  unknown: {
    strength: 'Cotidal does not know how strong a drink is. Ask the bartender.',
    'alcohol-free': 'Cotidal has no alcohol-free drinks yet. Ask the bartender what they pour.',
    allergy: 'Cotidal cannot say what is safe with an allergy or a diet. Ask the bartender.',
    calories: 'Cotidal does not count calories or sugar.',
    price: 'Cotidal does not compare prices.',
  },
} as const;

/**
 * `/`, the one app screen: your terrain on the map, one search in the header
 * over drinks and bars, and one card for everything else (`Explore.tsx`).
 */
/** Where you are choosing a drink: tapping the card's title lists these. */
export const places = {
  change: 'Change place',
  anywhereNote: 'Every drink we know',
  /** What a bar has to choose from, so a place with nothing says so before it is opened. */
  menu: (drinks: number, published: boolean) => `${published ? 'Menu from the bar' : 'Menu you added'} · ${drinks === 1 ? '1 drink' : `${drinks} drinks`}`,
  noMenu: 'No menu yet',
} as const;

export const explore = {
  title: 'Map',
  /** The map, read aloud. */
  mapLabel: 'Your map: every drink at its place, on the ground your answers and ratings make',
  /** The same map on a page that draws nobody's taste: a drink's, the front door. */
  chartLabel: 'The map: every drink at its place, rich to crisp and savory to sweet',
  /** The card, read aloud. */
  cardLabel: 'Drinks and bars',
  /** The card's handle, read aloud, and its words on a phone. */
  /** The card's title is a place: a bar, or this, every drink there is. */
  heading: 'Anywhere',
  backToStart: 'Anywhere',
  /** The way out of a screen, to one that reads it aloud. */
  backTo: (screen: string) => `Back to ${screen}`,
  search: 'Search',
  /** Under the list, for someone who has answered some: a few more. */
  moreQuestions: 'Answer more questions',
  /** The questions' page, in the app bar. */
  questionsTitle: 'Questions',
  yoursTitle: 'Your pours',
  barsNear: 'Bars near you',
  /** Under the first few of each, for the rest. */
  moreDrinks: 'More drinks',
  moreBars: 'More bars',
  searchThisMenu: 'Search this menu',
  clear: 'Clear',
  /** A bar with nothing on its menu yet: the map is empty under it. */
  noMenu: 'No known menu',
  noMenuBody: 'Add what they pour and each drink drops onto your map.',
  /** Search results with nothing to show. */
  nothing: 'Nothing on the map by that name.',
  /** On the map, under a drink you rated: its name and your rating. */
  ratedMark: (name: string, hedonic: number) => `${name} · ${hedonic}`,
  /** The same for a screen reader, which cannot see that the mark of a remembered drink is lighter. */
  ratedMarkLabel: (name: string, rating: SaidRating) => `${name} · ${ratingWords(rating)}`,
  /** The map's caption while it draws nobody's taste, where nothing else says what the marks are. */
  ringsCaption: 'Each ring is a drink',
  /** The legend under the card's head. */
  legend: { liked: 'Liked (7+)', poured: 'Other pours', ground: 'Your high ground', pinned: 'On this menu' },
} as const;

/** `/`, Your map: you — where you are, how sure, the way you came, and what moved you. */
export const mapPage = {
  title: 'Your map',
  heading: 'Your map',
  guestEyebrow: 'On this device',
  guestTitle: 'Keep your map with you',
  guestBody: 'As a guest, your coordinate and pours stay on this device. Sign in with Bluesky and they come with you, saved to your own account.',
  stats: {
    pours: 'Pours',
    bars: 'Bars',
    since: 'Since',
    moved: 'Moved in all',
  },
  /** Over the track figure, under the chart: the same track at a scale a half-point shows at. */
  upClose: 'The way you came, up close',
  /** The track figure, read aloud. */
  trackLabel: (pours: number) => `Your track, through ${pours === 1 ? 'one pour' : `${pours} pours`}`,
  /** What one pour did to your coordinate, at the end of its entry. */
  movedOf: (n: number) => `Moved ${n}`,
  held: 'Held',
  /** The last entry: where the track starts. */
  started: 'The questions',
  startedCentre: 'The center of the chart',
  startedAt: (coordinate: string) => `Started at ${coordinate}`,

  ledgerTitle: 'Recent pours',
  ledgerEmpty: 'No pours yet. Open a drink to rate it, and it lands here.',
  /** The three EKF readings beyond x/y, shown once at least 3 pours have trained them. */
  tolerancesTitle: 'Beyond the chart',
  tolerances: {
    bitter: 'Bitter',
    tannin: 'Structure',
    complexity: 'Complexity',
  },
} as const;

/**
 * What Your map and the rating sheet say to someone with no coordinate yet: what the loop
 * is, and the ways in.
 */
export const coldState = {
  /** One line on the smallest phones, so the search under it clears the button. */
  title: 'Map your taste',
  body: 'Start with a few quick questions, or rate a drink you just had. Every pour sharpens the map.',
  quizCta: 'Find your coordinate',
  guestCta: 'Rate one as a guest',
  /** To someone signed in, who is no guest. */
  memberCta: 'Rate a drink you had',
  guestNote: 'As a guest, it stays on this device.',
} as const;

/**
 * A drink picked on the map, kept on the device until it is rated: the strip
 * at the head of the card with inline rating cells.
 */
export const waitingPick = {
  atHome: 'At home',
  waiting: 'How is it?',
  pastWaiting: 'How was it?',
  justPicked: 'just picked',
  pickedMinutes: (mins: number) => `picked ${mins} min ago`,
  pickedHours: (hours: number) => (hours === 1 ? 'picked 1 hr ago' : `picked ${hours} hr ago`),
  lastNight: 'last night',
  pickedDays: (days: number) => `${days} days ago`,
  another: 'I’m having another',
  anotherHint: 'Tap a liking score to log this drink and keep your next round here.',
  didntHave: 'Didn’t have it',
  whatWasOff: 'What was off',
  dismiss: 'Set it aside',
} as const;

export const quadrants = [
  {
    id: 'deep',
    name: 'The Deep',
    axis: 'Rich · Savory',
    gloss: 'Dark, bitter, unhurried. Negronis, Manhattans, amaro, peat. Drinks that argue back.',
  },
  {
    id: 'salt-line',
    name: 'The Salt Line',
    axis: 'Crisp · Savory',
    gloss: 'Dry, mineral, exact. Martinis, fino sherry, a gin and tonic. Nothing hidden behind sugar.',
  },
  {
    id: 'eddy',
    name: 'The Eddy',
    axis: 'Rich · Sweet',
    gloss: 'Dense, warm, slow. Port, cream, coffee. Where the current pools at the end of the night.',
  },
  {
    id: 'surf',
    name: 'The Surf',
    axis: 'Crisp · Sweet',
    gloss: 'Bright, cold, quick. Spritzes, daiquiris, mojitos. Built for company.',
  },
] as const;

/**
 * Section labels. The page reads as a printed menu, and a menu names its
 * sections — these are the equivalent of "Plates" and "Cocktails" at the head
 * of a column.
 */

/** The words on the map's axes. Set in caps where they are drawn. */
export const axes = { rich: 'Rich', crisp: 'Crisp', sweet: 'Sweet', savory: 'Savory' } as const;

/** The part of the map a list is about: a coordinate, and how far from it. */
/** A quadrant's axis label as words: "Rich · Savory" → "Rich and savory". */
export function axisWords(axis: string): string {
  const [a, b] = axis.split(' · ');
  return b ? `${a} and ${b.toLowerCase()}` : axis;
}

/** Your menu on Compass: the top pick and the drinks after it. */
export const menu = {
  youAreIn: 'You are in',
  coldBody: 'Add your menu now. A few questions about your taste let us rank it, and your menu will be here when you finish.',
  empty: 'Nothing on the map fits these limits yet.',
} as const;

/** The chart: the whole map, your menu under it, and any drink on it. */
export const chart = {
  label: 'The chart',
  /** Your map's chart: you, the way you came, and what you have poured. */
  yoursLabel: 'Your map',
  legendYou: 'You',
  legendPoured: 'Other pours',
  findYours: 'Find your coordinate',
  howFar: 'How far',
  legendTrack: 'Your track',
  /** Which way a drink lies from you, in the axes' own words (`wayTo`). */
  way: { richer: 'richer', crisper: 'crisper', sweeter: 'sweeter', savory: 'more savory', here: 'right here' },
  wayOf: (words: string[]) => words.join(', '),
  /** Which way and how much, on a bar's menu (`degreesTo`): "a little crisper", "much sweeter and more savory". */
  degree: { little: (words: string) => `a little ${words}`, some: (words: string) => words, much: (words: string) => `much ${words}` },
  both: (words: string[]) => words.join(' and '),
  aroundTaste: 'right around your taste',
  /** How far, read aloud beside the figure. */
  farOf: (n: number) => `${n} away`,
  /** The mark for you on a map, read aloud. */
  you: 'Your coordinate',
  youIn: (region: string) => `Your coordinate, in ${region}`,
  lastPour: 'Your last pour',
  logThis: 'Rate this',
  /** The rating row on a drink's card: one tap logs it, where it says. */
  hadIt: 'Had it? Rate it',
  hadItAt: (bar: string) => `At ${bar}`,
  hadItHome: 'At home',
  hadItElsewhere: 'Somewhere else',
  pickThis: 'Pick this',
  readEntry: 'Read the entry',
  coldDrinkPrompt: 'Find your coordinate to see how close this sits to your taste.',
  close: 'Close',
  legendMenu: 'On your menu',
  legendElsewhere: 'Elsewhere',
  legendLiked: 'Liked (7+)',
  /**
   * Why a drink stands where it does on your menu: your own ratings, never a
   * predicted score (`relevanceOf`'s `evidence` and `rated`). Names come titled.
   */
  reason: reasonIn({ whose: 'your', gave: 'You gave it', answers: 'From your answers' }),
} as const;

/**
 * Your taste in the axes' own words (`leanings` in `terrain.ts`): one phrase
 * per hill, never a region's name.
 */
export const taste = {
  label: 'You lean',
  axis: { rich: 'rich', crisp: 'crisp', sweet: 'sweet', savory: 'savory' },
  /** A hill in the middle of both axes. */
  middle: 'balanced',
  /** One hill's phrase: "crisp and sweet", "savory", "balanced". */
  phrase: (x: 'rich' | 'crisp' | null, y: 'sweet' | 'savory' | null) => {
    const words = [x && taste.axis[x], y && taste.axis[y]].filter(Boolean);
    return words.length ? words.join(' and ') : taste.middle;
  },
  /** Every hill's phrase, highest first. */
  phrases: (hills: readonly { x: 'rich' | 'crisp' | null; y: 'sweet' | 'savory' | null }[]) =>
    hills.map((h) => taste.phrase(h.x, h.y)).join(' · '),
  /** The same, said to the person themselves. One hill in the middle leans no way, so it is not said to lean. */
  said: (hills: readonly { x: 'rich' | 'crisp' | null; y: 'sweet' | 'savory' | null }[]) =>
    hills.length === 1 && !hills[0].x && !hills[0].y ? { label: 'You like', phrase: 'the middle of the map' } : { label: taste.label, phrase: taste.phrases(hills) },
  sentence: (hills: readonly { x: 'rich' | 'crisp' | null; y: 'sweet' | 'savory' | null }[]) => {
    const { label, phrase } = taste.said(hills);
    return `${label} ${phrase}`;
  },
} as const;

/**
 * The drinks register. The premise is the separation: cocktail origin stories
 * are overwhelmingly unsourced retelling, and a product that claims to measure
 * taste precisely should be the one that says which is which.
 */
export const drinks = {
  eyebrow: 'Drinks',
  title: 'Every drink on the chart',
  intro:
    'Most of what gets said about a cocktail is repetition. Each entry gives the build, places the drink on the chart, and separates what is on the record from what bartenders only tell each other.',
  navLabel: 'Drinks',
  /** The way back from a drink's own page: to the drink on the map. */
  backLabel: 'On the map',
  coordinateLabel: 'Coordinate',
  buildLabel: 'The build',
  /** Over the prose of a drink or a region. */
  aboutLabel: (name: string) => `About ${name}`,
  documentedLabel: 'On the record',
  claimedLabel: 'Claimed, not established',
  sourcesLabel: 'Sources',
  optionalLabel: 'optional',
  glassLabel: 'Glass',
  methodLabel: 'Method',
  garnishLabel: 'Garnish',
  emptyQuadrant: 'Nothing written up here yet.',
  /** The regions as a filter on the map (`RegionFilter`). */
  filterLabel: 'Filter by region',
  /** On your map, on `/drinks/<slug>`, which does not know who is reading. */
  compareBody:
    'Every drink on the chart has a coordinate. Your map opens on this one; with no coordinate yet, a few questions place you first.',
  compareCta: 'See where it sits for you',
  /** Under a drink's entry: the drinks nearest it on the map. */
  nearLabel: 'Near it on the map',
} as const;

/**
 * A region on the map (`/?region=<id>`). The prose of each region lives in `src/content/regions/`;
 * these are the parts that are the same for all four, and they describe what
 * the product does rather than what a region means.
 */

export const regionPage = {
  /** Over a region's title: where it sits in the site, then its axis in words ("Rich and savory"). */
  eyebrow: (axis: string) => `Drinks · ${axisWords(axis)}`,
  /** Over the region's drinks. */
  drinksLabel: 'The drinks',
  orderingLabel: 'What it says about you',
  /** `axis` is a quadrant's axis label, e.g. "Rich · Savory". */
  ordering: (name: string, axis: string) =>
    `Your coordinate lands in ${name} when your answers lean ${axisWords(axis).toLowerCase()}. That is all it is: a position, worked out from the options you picked. The menu starts from that point, so the closer you sit to the drinks here, the sooner it reaches for them. Log what you drink and the menu learns from your ratings, here and in any other part of the map you like.`,
  /** Under the list: how a drink came to be in it. */
  placedNote:
    'A drink is here because the chart places it here. Cocktails and spirits are placed by hand; wines, beers, ciders and seltzers are placed from their style profile, never from a recipe’s proportions.',
  sharedLabel: 'What they share',
  sharedNote: (total: number) =>
    `Counted from the ingredients of the ${total} drinks written up here; an ingredient given as alternatives counts toward each. Wines, beers, ciders and spirits served alone list what they are made from, and share nothing on this list.`,
  sharedCount: (count: number, total: number) => `${count} of ${total}`,
} as const;

/**
 * One comparison (`compare.ts`, `Comparison.tsx`): a drink or a person against
 * a taste — yours, or the person's whose map it is. `whose` is "your" or
 * "@alice’s"; `who` is "you" or "@alice".
 */
export const compare = {
  /** `whose` for the reader's own map, and for someone else's. */
  yours: 'your',
  theirs: (who: string) => `${who}’s`,
  you: 'you',
  title: (whose: string) => `On ${whose} map`,
  fromLabel: 'From the nearest hill',
  wayLabel: 'Which way',
  drinkReach: (who: string, reach: boolean) =>
    reach ? `On the high ground: one ${who}’d reach for.` : `Outside the high ground: not one ${who}’d reach for yet.`,
  /** What is behind a person's comparison: the taste's own ratings of their top drinks. */
  personBehind: (whose: string, rated: readonly (SaidRating & { name: string })[]) =>
    rated.length
      ? `${whose[0].toUpperCase()}${whose.slice(1)} ratings of their top drinks: ${rated.map((r) => `${r.name} (${ratingWords(r)})`).join(', ')}`
      : `No ratings of their top drinks on ${whose} map yet.`,
  /** A region: how many of your top drinks are in it, and your ratings there. */
  regionReach: (n: number, of: number) => `${n === 0 ? 'None' : n} of your top ${of} ${n === 1 ? 'is' : 'are'} here.`,
  regionBehind: (rated: readonly (SaidRating & { name: string })[]) =>
    rated.length ? `Your ratings here: ${rated.map((r) => `${r.name} (${ratingWords(r)})`).join(', ')}` : 'You haven’t rated anything here yet.',
  partLabel: 'Where you part',
} as const;

export const publicMap = {
  eyebrow: 'Public map',
  /** The eyebrow on your own: what your own page is called. */
  selfEyebrow: 'Your link',
  coordinateLabel: 'Coordinate',
  title: (name: string) => `@${name}`,
  lands: 'Lands in',
  /** The readout's second cell: how many pours moved the map, or none yet. */
  poursLabel: 'Pours',
  quizOnly: 'None yet',
  them: 'Them',
  you: 'You',
  /** Two tastes compared (`compareTerrains`, `with=`): said in drinks, leading with where they part. */
  betweenLabel: (a: string, b: string) => `Between ${a} and ${b}`,
  inCommon: (n: number, of: number) => (n === 0 ? `None of the top ${of} in common` : `${n} of the top ${of} in common`),
  /** How to read the map when it carries two tastes: the first as ground, the second as lines alone. Never by color, which is the theme’s to choose. */
  compareKey: (b: string, isYou: boolean) => `The shaded ground is this map; the unshaded lines are ${isYou ? 'yours' : `${b}’s`}.`,
  onlyLabel: (who: string, notWho: string) => `${who} would reach for, ${notWho} wouldn’t`,
  bothLabel: 'One for both',
  nearLabel: 'Close to this coordinate',
  /** `?drink=` on someone's map: the drink, and where it lies from them (`wayTo`). */
  drinkLabel: 'A drink on this map',
  drinkWay: (who: string, distance: number, words: string) => `${distance} from ${who}, ${words}`,
  drinkFromYou: 'you',
  drinkForYou: 'Where it sits for you',
  /** On a made-up person's map (`sample-people.ts`): said before anything else. */
  sampleNote: 'A made-up person, to show what someone’s map looks like. Their ratings are invented.',
  /** Their taste in the axes' words (`leanings`), as the map's card says yours. */
  leanLabel: (self: boolean) => (self ? 'You lean' : 'Leans'),
  /** Their menu: the drinks highest on their terrain, each with what put it there. */
  menuLabel: (self: boolean) => (self ? 'Your menu' : 'Their menu'),
  /** What put a drink on their menu (`chart.reason`, said of them). */
  reason: reasonIn({ whose: 'their', gave: 'Rated', answers: 'From their answers' }),
  selfNote: 'This is your link: your map as anyone who opens it sees it, drawn from the record in your own account.',
  linkLabel: 'Your link',
  permanentLink: 'Permanent link',
  permanentLinkNote: 'Use this link if you want it to keep working when your handle changes.',
  /** To anyone else reading it, over the button that ranks drinks for you and them (`overlays.findOne`). */
  togetherBody: 'See what you’d both go for. If you’re new here, it asks you two quick questions first.',
  guestCta: 'Find your coordinate',
  noPalateTitle: 'No coordinate here yet.',
  noPalateBody: 'This account exists, but it has not published a palate.',
  notFoundTitle: 'Nobody by that name.',
  notFoundBody: 'That handle does not resolve to an account.',
  unavailableTitle: 'The record did not answer.',
  unavailableBody: 'Their server did not respond in time. Try again in a moment.',
  description: (name: string, leans: string) => `@${name} leans ${leans}. Where do you?`,
  plotLabel: (who: string) => `${who} on the palate map`,
  /** On your own map: comparing with someone. Opening theirs draws your terrain over it. */
  compareTitle: 'Compare palates',
  followsLede: 'People you follow who have a map, most in common first.',
  followsContrast: (drink: string) => `They’d reach for ${drink}`,
  compareHint: 'Or type any Bluesky handle to compare maps.',
  compareLabel: 'A Bluesky handle',
  comparePlaceholder: 'friend.bsky.social',
  compareSubmit: 'Compare',
} as const;

/** What a list is ranked by and from: who is on the map, a bar, and a type of drink. */
export const overlays = {
  /** The app bar's button, read aloud: how many are on the map with you. */
  peopleButton: (count: number) => (count === 0 ? 'Add people to the map' : `People on the map with you: ${count}`),
  peopleTitle: 'Who’s on the map',
  peopleLine: 'Add someone, and every list is ranked for all of you.',
  peopleDone: 'Done',
  handleLabel: 'Bluesky handle',
  handlePlaceholder: 'friend.bsky.social',
  suggestionsLabel: 'Matching accounts',
  add: 'Add',
  adding: 'Loading…',
  trySample: 'Or try a sample:',
  sampleSurf: 'surf.test',
  sampleDeep: 'deep.test',
  remove: (label: string) => `Remove ${label}`,
  types: {
    Cocktail: 'Cocktails',
    Wine: 'Wine',
    Beer: 'Beer',
    Cider: 'Cider',
    Seltzer: 'Seltzers',
    Spirit: 'Spirits',
  } as const,
  typeLabel: 'Filter by drink type',
  /** The same, on the button. */
  typeButton: 'Filter',
  notFound: (actor: string) => `No palate found for ${actor}.`,
  alreadyAdded: (actor: string) => `${actor} is already on the map.`,
  maxTable: 'That’s everyone: the map takes five people besides you.',
  /** Table lens card headings. */
  tableTitle: 'For everyone',
  tableNote: 'Safest bets for all of you',
  tableEmpty: 'No drink on the map clears everyone’s limits.',
  tableContrast: 'Widest contrast',
  /** The button that ranks drinks for you and whoever is on the map: on someone's own page, and over the two questions. */
  findOne: (others: number) => (others > 1 ? 'Find one for all of us' : 'Find one for both of us'),
  /** With someone on the map and no taste of your own, before the questions. */
  guessOffer: 'Two questions, and this list is ranked for you too.',
  /** Under the title, when yours is only two answers old. */
  rankedRoughly: (line: string) => `${line}. Yours is a first guess, from two answers.`,
  /** Under the title of any list ranked for more than you: whose tastes put it in order. */
  rankedFor: (names: readonly string[]) =>
    `Ranked for ${new Intl.ListFormat('en-US').format(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} others`] : names)}`,
} as const;
