import { compass } from './map';

/** Connections, signing out, sign-in connect flow, and bar/venue publishing copy. */


/**
 * Retaking the questions, from Reset your taste; and the header's word for an account it cannot name.
 */
export const account = {
  title: 'Your account',
  /** The header's link where the page cannot know who is reading (prerendered). */
  neutral: 'Account',
  startOverBody:
    'Retake the questions for a new coordinate. It replaces the one you have. Your pours and ratings stay, and still shape your map.',
  startOverCta: 'Retake the questions',
  /** The row says Retake the questions; this starts them. */
  startOverGo: 'Start',
} as const;

const AVOID_LABELS = { smoke: 'Smoke', bitter: 'Bitter', anise: 'Anise (licorice)' } as const;
const COUNT = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Changing or clearing your taste (`ResetTaste`), mildest first: a member's at `/reset`, a guest's in the card. */
export const reset = {
  title: 'Reset your taste',
  lede: 'Change part of your taste, or clear it.',
  changeTitle: 'Change',
  clearTitle: 'Clear',
  nothing: 'There is nothing here to reset yet.',
  failed: 'That did not go through, or only part of it did. Try again.',
  avoid: {
    title: 'What you avoid',
    note: (avoided: readonly (keyof typeof AVOID_LABELS)[]) => avoided.map((a) => AVOID_LABELS[a]).join(', ') || 'Nothing',
    body: 'Drinks with these are left off your menu.',
    labels: AVOID_LABELS,
    cta: 'Save',
    done: 'Saved. Your menu follows what you avoid now.',
  },
  retakeNote: 'A new coordinate. Your ratings stay.',
  memory: {
    title: 'Clear ratings from memory',
    count: (n: number) => COUNT(n, 'drink', 'drinks'),
    device: 'They come off this device, and your map no longer counts them. Your pours stay. This can’t be undone.',
    account: 'They are deleted from your account, and your map no longer counts them. Your pours stay. This can’t be undone.',
    done: 'Your ratings from memory are cleared.',
  },
  pours: {
    title: 'Clear your pours',
    count: (n: number) => COUNT(n, 'pour', 'pours'),
    device: 'Every pour comes off this device, and your coordinate goes back to where it was before them. Ratings from memory stay. This can’t be undone.',
    account:
      'Every pour is deleted from your account, and your coordinate goes back to where it was before them. Ratings from memory stay. This can’t be undone. Anything you posted to Bluesky stays there.',
    done: 'Your pours are cleared.',
    /** With no answers on record to go back to (`withoutPours`). */
    stayed: 'Your pours are cleared. Your coordinate stays where it was.',
  },
  everything: {
    title: 'Clear everything',
    note: 'Your coordinate, answers, pours and ratings',
    device: 'Your coordinate, your answers, every pour and every rating come off this device. This can’t be undone.',
    account:
      'Your coordinate, your answers, every pour and every rating are deleted from your account. This can’t be undone. You stay signed in, and anything you posted to Bluesky stays there.',
    confirm: 'Yes, clear all of it',
    done: 'Everything is cleared. Find a new coordinate whenever you like.',
  },
} as const;

/** A row that opens in place (`DisclosureRow`). */
export const disclosure = { show: 'Show', hide: 'Hide', review: 'Review' } as const;

/** Signing out: the menu's row, and the page that answers when a finished quiz has not reached the account (`/sign-out`). */
export const signOut = {
  action: 'Sign out',
  unsavedTitle: 'Your answers haven’t saved.',
  unsavedBody: 'Your latest answers are only on this device. Signing out now loses them.',
  goBack: 'Go back and save them',
  anyway: 'Sign out anyway',
} as const;

/**
 * `/connections`: what may act for a member's account — the chat assistants
 * they let in, posting to Bluesky, and Cotidal itself — and ending each.
 */
export const connections = {
  title: 'Connections',
  signedInAs: 'Signed in as',
  lede: 'What can use your account, and how to stop it.',

  assistantsTitle: 'Chat assistants',
  assistantsLede:
    'Assistants you have let use Cotidal as you. They keep working after you sign out here. Disconnecting one ends its access at once.',
  assistantsNone: 'No assistant is connected.',
  howToConnect: 'Connect one',
  publicAssistantTitle: 'Use your public map in chat',
  /** When member connections are off here: what still works, and where to set it up. */
  assistantsOff: 'An assistant can read your map by your handle, with nothing to connect here.',
  howToSetUp: 'Set one up',
  unnamed: 'An assistant with no name',
  unverified: 'Name given by the assistant',
  verified: (domain: string) => `From ${domain}`,
  sendsTo: (host: string) => `Access goes to ${host}`,
  connectedOn: (date: string) => `Connected ${date}`,
  canRead: 'Reads your palate and your pours',
  canLog: 'Reads your palate and pours, and logs pours you tell it about',
  disconnect: 'Disconnect',
  disconnected:
    'Disconnected. Remove Cotidal from that assistant’s settings too, or it will ask to connect again.',
  disconnectFailed: 'That did not go through. Try again.',

  /** Shown while Cotidal has not been allowed to post for this member. */
  postingTitle: 'Posting to Bluesky',
  postingBody: 'Cotidal can’t post for you yet. Nothing posts unless you choose to share it.',
  allowPosting: 'Allow',
  postingAllowed: 'Cotidal can post for you now, when you choose to share something.',
  postingFailed: 'That did not go through. Try again.',

  accessTitle: 'Cotidal',
  revoke: 'Revoke Cotidal’s access',
  revokeNote: 'Signs you out, ends Cotidal’s access and disconnects your assistants. Your records stay in your account.',
  revokeFailed: 'Cotidal could not finish revoking access. Try again.',
  revokeConfirm: 'I want to end Cotidal’s access and disconnect my assistants.',
} as const;

/** Sharing your map, on your own link. */
export const shareMap = {
  title: 'Share your map',
  post: 'Share to Bluesky',
  body: 'A Bluesky post with your region, the drink nearest you, and the link.',
  cta: 'Share',
  shared: 'Posted to your feed.',
  failed: 'That did not go through. Try again.',
  /** Back from allowing posting: the share itself is still theirs to press. */
  ready: 'Cotidal can post for you now. Choose Share again.',
} as const;

export const connect = {
  title: 'Keep your map with you.',
  /** Compact subtitle inside the in-app sheet so the form stays above the fold. */
  sheetLede: 'Your coordinate, pours, and a link to your map — saved in your own Bluesky account.',
  /** The sign-in page's lede: what differs, which also says that nothing else does. */
  lede: 'As a guest, your coordinate and pours stay on this device. Sign in with Bluesky and they’re kept in your own account instead.',
  continueAs: 'Continue on this device',
  continueAsAccount: (name: string) => `Continue as ${name}`,
  forgetAccount: (handle: string) => `Forget @${handle} on this device`,
  orAnother: 'Or sign in with another handle',
  label: 'Your handle',
  placeholder: 'you.bsky.social',
  handleHelp: 'You can enter your full handle even if it does not appear in the suggestions.',
  suggestionsLabel: 'Matching accounts',
  /** Beside the button, read before it is tapped: what signing in makes public. */
  publicNote: 'Your map, answers and ratings are saved as public records in your Bluesky account. Nothing posts to your feed unless you share it.',
  submit: 'Sign in',
  connecting: 'Opening your account…',
  noAccountPrompt: 'New to Bluesky?',
  createAccount: 'Create a Bluesky account',
  creating: 'Opening Bluesky…',
  guest: 'Keep browsing as a guest',
  disabled: 'Signing in is switched off for now. Everything else works.',
  /**
   * What signing in buys, in the order a guest will feel it. One list, used
   * by the landing page's sign-in section and the in-app sheet alike, so the
   * promise cannot drift between them. Only what a guest does not already
   * have: rating, the menu and the map all work signed out, on the device.
   * "Following" says plainly it is later.
   */
  buys: [
    {
      title: 'On any phone',
      // Whose account it is, and that it is public, is "Whose log it is"; this is only the phone.
      body: 'Your coordinate and every pour follow you to the next phone, and survive a cleared browser.',
    },
    {
      title: 'A map you can send',
      body: 'Your map at a link of its own. A friend who opens it sees where your tastes overlap, and a drink each of you would reach for that the other wouldn’t.',
    },
    {
      title: 'In your chat assistant',
      body: 'Connect Claude, or any assistant that supports MCP, and ask it what to drink. It reads your map. Later: the pours of the people you follow.',
    },
  ],
} as const;

export const venuesCopy = {
  eyebrow: 'For bars',
  title: 'A website for your bar, free.',
  subtitle:
    'Sign in with your bar’s Bluesky account, type in your menu and hours, and your site is live. Patrons can also see which of your drinks fit their taste. No approval queue, and no website or domain needed.',
  getTitle: 'What you get',
  /** `example` names the made-up bar's page that shows it (`BarPitch.astro`). */
  get: [
    {
      title: 'A site of your own',
      description: 'Your menu, hours, address and reservations link on one page, with your photo and your color.',
      example: 'site',
      exampleLabel: 'See an example site',
    },
    {
      title: 'Your menu on the map',
      description: 'Someone who has a coordinate sees which of your drinks fit their taste.',
      example: 'menu',
      exampleLabel: 'See an example menu',
    },
    {
      title: 'Photos and pours from your patrons',
      description: 'Show the menu photos they post, with their name. Let them share a pour with your bar alone.',
    },
    {
      title: 'It stays yours',
      description:
        'What you publish is saved, in public, to your bar’s own Bluesky account. If you have a website, we check that its domain points to that account and say so on your site.',
    },
  ],
  later: 'Later: a postcard with a one-time code to confirm your address, what your patrons’ tastes add up to, and your site on your own domain.',
} as const;

/** `/bars` to a claimed bar: a row for each thing it can change (`BarDashboard.astro`). */
export const barDashboard = {
  seeSite: 'See your site',
  change: 'Change',
  close: 'Close',
  menuTitle: 'Menu',
  menuNote: (drinks: number, bespoke: boolean) =>
    drinks > 0 ? (drinks === 1 ? '1 drink' : `${drinks} drinks`) : bespoke ? 'Bartender’s choice, no printed menu' : 'Nothing on it yet',
  detailsTitle: 'Name, address, hours and links',
  detailsNote: 'What people need to find you and book',
  lookTitle: 'Photo and color',
  lookNote: (photo: boolean) => (photo ? 'Your photo is at the top of your site' : 'No photo yet'),
  photosNote: (n: number) => (n === 0 ? 'None on your site yet' : n === 1 ? '1 on your site' : `${n} on your site`),
  elsewhereNote: 'Link it from Google and OpenStreetMap',
} as const;

/** Claiming a bar on `/bars` (`#claim`): the self-serve venue claim & menu publisher. */
export const barPublish = {
  title: 'Claim your bar',
  allowPublishing: 'Allow venue publishing',
  allowPublishingHint: 'Allow Cotidal to save public venue and menu records before filling out the form.',
  /** For anyone not signed in: claiming is done as the bar's own account. */
  signInToClaim: 'Sign in as your bar to claim it',
  /** Over the form, to a signed-in account. */
  lede: 'Fill this in as your bar. It is saved, in public, to that account, and becomes your bar’s site.',
  publishingAs: 'Publishing as',
  nameLabel: 'Bar name',
  namePlaceholder: 'Attaboy',
  descriptionLabel: 'Short description (optional)',
  descriptionPlaceholder: 'Classic and bespoke cocktails on the Lower East Side.',
  socialLabel: 'Instagram or other page (optional)',
  socialPlaceholder: 'https://www.instagram.com/…',
  addressLabel: 'Address (optional)',
  streetLabel: 'Street',
  localityLabel: 'City',
  regionLabel: 'State or region',
  postalCodeLabel: 'Postal code',
  countryLabel: 'Country (US)',
  countryHint: 'Two letters, such as US, CA or GB',
  websiteLabel: 'Your own website (optional, checked against your account)',
  websitePlaceholder: 'https://attaboy.nyc',
  hoursLabel: 'Hours (optional)',
  hoursPlaceholder: 'Tue–Thu, 5 pm–midnight\nFri–Sat, 5 pm–2 am',
  reservationsLabel: 'Reservations link (optional)',
  reservationsPlaceholder: 'https://resy.com/cities/ny/...',
  menuStyleLabel: 'Menu style',
  menuStyleWritten: 'Written menu',
  menuStyleBespoke: 'Bespoke / bartender’s choice (no printed menu)',
  osmIdLabel: 'OpenStreetMap ID (optional)',
  osmIdPlaceholder: 'node/123456789',
  fsqIdLabel: 'Foursquare Open Places ID (optional)',
  fsqIdPlaceholder: '4b5c6d7e8f9a0b1c2d3e4f5a',
  menuTitleLabel: 'Menu title (optional)',
  menuTitlePlaceholder: 'Winter Cocktails',
  menuLinesLabel: 'Menu (optional)',
  menuLinesPlaceholder: '## Stirred\nPaper Plane — bourbon, Aperol, Amaro Nonino, lemon $15\nNegroni $14',
  menuLinesHint: 'One drink per line, with its ingredients after a dash and its price at the end. Start a line with ## to name a section.',
  /** The optional fields, in one row that opens. */
  detailsTitle: 'Address, hours and links',
  detailsNote: 'All optional. You can add them later.',
  submit: 'Publish',
  published: 'Saved. Your bar’s site is live.',
  needName: 'Enter your bar’s name first.',
  invalidWebsite: 'Website must start with https:// or http://.',
  invalidSocial: 'The link to your other page must start with https:// or http://.',
  needCountry: 'Add your address’s country as two letters, such as US.',
  invalidReservations: 'Reservations link must start with https:// or http://.',
  domainMismatch: (domain: string, did: string) =>
    `${domain} does not resolve to ${did}. Set your handle to ${domain} or serve your DID at https://${domain}/.well-known/atproto-did, then try again. Or leave the website out for now: your bar’s site works without it.`,
  domainCheckFailed: 'Could not check that domain right now. Try again in a moment.',
  publishFailed: 'Could not save your bar. Try again.',
  changedElsewhere:
    'Your bar’s details changed after you opened this form, so nothing was saved. Publish again to replace them with what is here, or reload the page to see them.',
  detailsUnavailable: 'Your account’s server didn’t answer, so we can’t show what your bar has saved. Try again in a moment.',
} as const;

/** `/bars#space` — a claimed bar opening its space, so patrons can share pours with it alone. */
export const barSpace = {
  title: 'Pours shared with your bar',
  lede: 'Let patrons share a pour with your bar only, instead of posting it publicly. Each one stays in the patron’s own repository; your account reads them, other patrons don’t.',
  scopeNote: 'The first time, you sign in again so your server can grant Cotidal the right to open this one space. Patrons are never asked for it.',
  submit: 'Accept shared pours',
  opened: 'Your space is open. Patrons rating a drink here can now share it with your bar alone.',
  noVenue: 'Claim your bar above first: patrons find your space through your venue record.',
  unsupported: 'Your account’s server doesn’t host spaces yet, so it can’t accept shared pours. Nothing was changed.',
  failed: 'Could not open your space. Try again in a moment.',
  signInFailed: 'Could not start the sign-in. Try again in a moment.',
  isOpen: 'Your bar takes shared pours.',
  manageStaff: 'Manage staff',
  staffTitle: 'Staff',
  staffLede: 'People who work your bar can read what patrons share with it, from their own accounts. Patrons can’t read each other’s.',
  staffLinkLabel: 'Send your staff this link to read them:',
  readShared: 'Read what patrons shared',
  noStaff: 'No staff yet: only your bar’s account reads shared pours.',
  staffLabel: 'Add by Bluesky handle',
  staffPlaceholder: 'alice.bsky.social',
  addStaff: 'Add to staff',
  removeStaff: 'Remove',
  staffAdded: (who: string) => `${who} can now read pours shared with your bar.`,
  staffRemoved: 'Removed. They can no longer read pours shared with your bar.',
  staffNotFound: 'No account by that handle. Check the spelling, without the @ if it still fails.',
  staffLookupFailed: 'Could not look up that handle right now. Try again in a moment.',
  staffNeedsSpace: 'Open your space first, then add staff.',
  staffRefused: 'Your account’s server refused that change. Nothing was changed.',
  staffInvalid: 'That’s your bar’s own account: it already reads everything shared with it.',
} as const;

/** `/bars#photos` — a claimed bar choosing which patrons' menu photos its page shows. */
export const barPhotos = {
  title: 'Menu photos from your patrons',
  lede: 'When someone posts a photo of your menu from Cotidal, paste the link to their post to show it on your page, with their name. The photo stays theirs: if they delete the post, it leaves your page.',
  linkLabel: 'Link to the post',
  linkPlaceholder: 'https://bsky.app/profile/alice.bsky.social/post/…',
  add: 'Show this photo',
  remove: 'Remove',
  noVenue: 'Claim your bar above first, then choose photos for its page.',
  unreadable: 'Some photos can’t be shown right now: the post was deleted, or its server didn’t answer.',
  added: 'That photo is on your page.',
  removed: 'Removed from your page. The post is still theirs.',
  badLink: 'That isn’t a link to a Bluesky post. Open the post, choose Copy link to post, and paste that.',
  notFound: 'No menu photo there. It has to be posted from Cotidal, which is where the photographer agrees to your using it.',
  notAllowed: 'That photo was posted for a different bar, so it can’t go on your page.',
  full: 'Your page shows four photos at most. Remove one first.',
  unavailable: 'Could not read that post right now. Try again in a moment.',
  failed: 'Could not change your photos. Try again.',
} as const;

/** `/bars#site` — a claimed bar's site: its address, and its photo and color. */
export const barLook = {
  title: 'Your bar’s site',
  photoLabel: 'A photo of your bar',
  newPhotoLabel: 'A different photo',
  photoHint: 'JPEG, PNG or WebP, up to 15 MB. We make it smaller and remove where it was taken. It is saved to your account, in public.',
  altLabel: 'What the photo shows',
  altPlaceholder: 'Six stools along a zinc bar',
  removePhoto: 'Remove this photo',
  colorLabel: 'Your color',
  colorHint: 'It fills the top of your site. The words on it turn black or white, whichever reads better.',
  save: 'Save photo and color',
  saved: 'Saved to your site.',
  tooBig: 'That photo is over 15 MB. Choose a smaller one.',
  notAPhoto: 'Could not read that photo. Try a JPEG or PNG.',
  photosOff: 'Photos can’t be added right now. Nothing was changed.',
  failed: 'Could not save that. Try again.',
  elsewhereTitle: 'Send people to it',
  google: 'Google: paste the address as the website, or the menu link, in your Business Profile.',
  osm: 'OpenStreetMap: add it to your bar as its website, or as website:menu if you have another.',
  osmEdit: 'Edit your bar on OpenStreetMap',
} as const;

/** `/bars/shared` — pours patrons shared with a bar, as the bar or its staff read them. */
export const sharedPours = {
  eyebrow: 'For bars',
  title: 'Shared with your bar',
  lede: 'Pours patrons chose to share with your bar only, read fresh from each patron’s own account. Other patrons can’t see them.',
  signIn: 'Sign in as your bar, or as its staff',
  barNotFound: 'No account by that handle.',
  grantOwn: 'Reading what patrons shared needs one more permission from your account’s server. Sign in again once to grant it.',
  grantStaff: (bar: string) =>
    `To read what patrons shared with ${bar}, sign in again once to let Cotidal read bars you work at. ${bar} has to have added you as staff.`,
  grantSubmit: 'Sign in to read',
  grantRefused: 'Your account’s server wouldn’t vouch for this read. Sign out and in again, then try once more.',
  signInFailed: 'Could not start the sign-in. Try again in a moment.',
  notStaff: (bar: string) => `${bar} hasn’t added you as staff. Ask them to add your handle on their Cotidal bar page.`,
  noSpaceOwn: 'Your bar isn’t taking shared pours yet. Open its space on the bar page first.',
  noSpace: (bar: string) => `${bar} isn’t taking shared pours.`,
  unavailable: 'A server didn’t answer. Try again in a moment.',
  listTitle: (bar: string) => `Shared with ${bar}`,
  count: (n: number) => (n === 1 ? '1 pour' : `${n} pours`),
  none: 'Nothing shared yet. Patrons can share a pour when they open your bar from its page.',
  rowNote: (patron: string, date: string) => `${patron} · ${date}`,
  wouldOrderAgain: 'Would order again',
  wouldNotOrderAgain: 'Wouldn’t order again',
  unreadable: (n: number) =>
    n === 1 ? 'One patron’s server didn’t answer; their pours are missing.' : `${n} patrons’ servers didn’t answer; their pours are missing.`,
  barLabel: 'Read another bar you work at',
  barPlaceholder: 'attaboy.nyc',
  barSubmit: 'Read',
  footnote: 'Shared pours stay in each patron’s own repository. Cotidal reads them when you open this page and keeps nothing.',
} as const;

/** `/v/<handle>` & `/v/osm/<type>/<id>` — live AT Protocol and unclaimed OSM venue pages. */
export const venuePage = {
  eyebrow: 'Venue',
  unclaimedEyebrow: 'Unclaimed venue',
  unclaimedTag: 'Unclaimed · OpenStreetMap',
  fsqTag: 'Foursquare linked',
  bespokeTag: 'Bespoke · no menu',
  sharedPoursTag: 'Takes shared pours',
  placePageLabel: 'Place page',
  menuTitle: 'Current menu',
  photosTitle: 'Menu photos',
  photoBy: 'Photo by',
  /** The photographer asked not to be named. */
  photoByPatron: 'Photo by a patron',
  /** They can be named, but their handle can't be confirmed just now. */
  photoPost: 'See the post',
  noMenu: 'This venue has claimed its handle, but has not published a menu yet.',
  bespokeMenu:
    'Bespoke cocktail bar — drinks are made to order rather than from a printed menu. Tell the bartender your coordinate.',
  noVenueTitle: 'No bar claimed here yet.',
  noVenueBody: 'This account exists, but it has not claimed a bar yet.',
  notFoundTitle: 'No bar by that handle.',
  notFoundBody: 'That handle does not resolve to an account.',
  osmNotFoundTitle: 'No place at that OpenStreetMap ID.',
  osmNotFoundBody: 'Check the link or search for the bar on the map.',
  unavailableTitle: 'The venue’s server did not answer.',
  unavailableBody: 'Try again in a moment.',
  osmUnavailableTitle: 'OpenStreetMap did not answer.',
  publishedOn: (date: string) => `Published ${date}`,
  siteLabel: 'The bar’s site',
  websiteLabel: 'Website',
  menuLinkLabel: 'Menu',
  phoneLabel: 'Phone',
  reservationsLabel: 'Reservations',
  domainVerified: 'Domain matched',
  rankForMe: 'Rank this menu for you',
  /** Under a bar's menu, for a reader with no coordinate yet: the questions, finishing on this menu. */
  findYoursLead: 'A few questions, and this menu is ranked for your taste.',
  findYoursCta: 'Find your coordinate',
  captureOnMap: 'Open on the map & paste menu',
  claimBar: 'Claim this bar',
  claimBody:
    'Own or run this bar? Claim it with your domain handle to publish your live menu and link your OpenStreetMap and Foursquare IDs.',
  detailsTitle: 'Place details',
  addressLabel: 'Address',
  hoursLabel: 'Hours',
  outdoorSeatingLabel: 'Outdoor seating',
  placeIdsLabel: 'Open place IDs',
  yes: 'Yes',
  no: 'No',
  sightingsTitle: 'Menu & palate footprint',
  noSightings:
    'No patron menu sighting is linked to this place yet. If this bar has a written menu, paste or photograph it on the map to rank it for your palate; if it pours bespoke drinks to order, tell the bartender your coordinate.',
  openMapLink: 'Open on the map',
  onMap: 'On the map',
  unplaced: 'House pour',
} as const;

/** `/bars/<handle>` — a bar's own site, for its guests. */
export const barSite = {
  fictional: 'A made-up bar, to show what a bar’s site looks like.',
  makeYours: 'Make one for your bar',
  drinks: 'Drinks',
  visit: 'Plan a visit',
  hours: 'Hours',
  address: 'Address',
  reservations: 'Reservations',
  reserve: 'Reserve a seat',
  elsewhere: 'Elsewhere',
  website: 'Website',
  /** Its page on another site, by that site's name: "instagram.com". */
  social: (host: string) => `On ${host}`,
  match: compass.atMenu.findMine,
  matchHint: 'See which drinks on this menu fit your taste.',
  menuEmpty: 'The bar has not published a menu yet.',
  bespoke: 'No printed menu: tell the bartender what you like, and they make it.',
  /** The photo's words when the bar wrote none. */
  photoOf: (name: string) => `${name}, photographed by the bar`,
  publishedBy: (who: string) => `Published by ${who}.`,
  unverified: 'Cotidal has not checked that this account belongs to the bar.',
  builtWith: 'Built with Cotidal',
} as const;
