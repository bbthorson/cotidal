/** Account, settings, sign-in connect flow, and bar/venue publishing copy. */


/**
 * Starting over, which a guest finds at the foot of Your map and a member on
 * Settings; and the header's word for an account it cannot name.
 */
export const account = {
  title: 'Your account',
  /** The header's link where the page cannot know who is reading (prerendered). */
  neutral: 'Account',
  startOver: 'Start over',
  startOverBody:
    'Retake the questions for a new coordinate. It replaces the one you have; the pours you have logged stay in your log.',
  startOverCta: 'Retake the questions',
  startOverCancel: 'Keep it',
} as const;

/**
 * `/settings` — a member's account, as one screen of rows: who they are
 * signed in as (and signing out), their link (`/p/<handle>`), the chat assistants they
 * have let act as them, and starting over.
 */
export const settings = {
  title: 'Settings',
  signedInAs: 'Signed in as',
  signOut: 'Sign out on this device',
  signOutAction: 'Sign out',
  accessTitle: 'Account access',
  tasteTitle: 'Taste preferences',
  retake: 'Retake the taste quiz',
  review: 'Review',
  show: 'Show',
  hide: 'Hide',
  codeTitle: 'Permanent link and QR code',
  codeNote: 'Keep a link that survives a handle change, or print your coaster.',
  publicAssistantTitle: 'Use your public map in chat',
  signOutNote: 'Signing out clears your coordinate from this device. It stays in your account, and connected assistants keep working.',

  revoke: 'Revoke Cotidal access',
  revokeNote: 'Ends Cotidal access and disconnects your linked assistants. Your records stay in your account.',
  revokeFailed: 'Cotidal could not finish revoking access. Try again.',
  revokeConfirm: 'I want to end Cotidal access and disconnect my linked assistants.',
  sharePermission: 'Allow Cotidal to post, then return here and choose Share again.',
  connectPosting: 'Allow Bluesky posting',
  mapTitle: 'Public map',
  publicMap: 'Open public map',
  publicMapBody: 'Your map as anyone who opens it sees it, and where you compare with people you follow.',
  open: 'Open',
  share: 'Share to Bluesky',
  shareBody: 'A Bluesky post with your region, the drink nearest you, and the link.',
  shareCta: 'Share',
  shared: 'Posted to your feed.',
  shareFailed: 'That did not go through. Try again.',
  shareNoMap: 'There is no map on your account to share yet. Answer the questions first.',

  assistantsTitle: 'Chat assistants',
  assistantsLede:
    'Assistants you have let use Cotidal as you. Disconnecting one revokes its access at once; to reconnect, you approve it again.',
  assistantsNone: 'No assistant is connected.',
  howToConnect: 'Connect one',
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
      body: 'Ask a chat assistant what to drink, with your coordinate in hand. Later: the pours of the people you follow.',
    },
  ],
} as const;

export const venuesCopy = {
  eyebrow: 'For bars',
  title: 'Claim your bar with your own domain.',
  subtitle:
    'Connect your bar’s website to your Bluesky account and publish your menu directly. No approval queue, no middleman, nothing for us to grant.',
  todayTitle: 'On the protocol today',
  today: [
    {
      title: 'Website matched to your account',
      description:
        'A venue record held in your bar’s own account. Claiming checks that your bar’s website domain resolves to that account, then renders your bar live at /v/your-domain.',
    },
    {
      title: 'Menus as snapshots',
      description:
        'Each menu is published as a dated snapshot rather than overwritten, so a menu from March stays true about March. Cotidal renders your current menu with sensory coordinates.',
    },
    {
      title: 'Photos of your menu, credited',
      description:
        'When someone posts a photo of your menu from Cotidal, you can show it on your page with their name beside it. The photo stays theirs.',
    },
    {
      title: 'Pours that name your bar',
      description:
        'Every pour a member logs records the bar by name. When you claim your domain, reconciling those pours to your bar happens without rewriting anyone’s record.',
    },
  ],
  laterTitle: 'Coming next',
  later: [
    'Later: address confirmation by mail — a postcard sent to the bar with a one-time code to prove you are at that address.',
    'Later: what your patrons have logged at your bar, and where their palates sit on the map.',
    'Later: your menu on your own domain, rendered from your own records.',
    'Later: syncing the menu from your point-of-sale system.',
    'Later: for bartenders, a profile that links the specs you wrote and counts where they are poured. Adoption, never a score.',
  ],
  examplesTitle: 'Example menus',
  examplesSubtitle:
    'Drinks from well-known bars, placed on the map by us to show what a published menu carries. These bars have published nothing here and are not affiliated with Cotidal.',
  exampleTag: 'Example',
  examplesSpecs: (n: number) => `On the map (${n})`,
  publishCta: 'Claim your bar',
} as const;

/** Claiming a bar on `/bars` (`#claim`): the self-serve venue claim & menu publisher. */
export const barPublish = {
  allowPublishing: 'Allow venue publishing',
  allowPublishingHint: 'Allow Cotidal to save public venue and menu records before filling out the form.',
  /** For anyone not signed in: claiming is done as the bar's own account. */
  signInToClaim: 'Sign in as your bar to claim it',
  lede: 'Sign in with your bar’s Bluesky account and enter its website. We check that the domain resolves to your account, then publish your venue record and a dated menu snapshot to your repository.',
  publishingAs: 'Publishing as',
  nameLabel: 'Bar name',
  namePlaceholder: 'Attaboy',
  descriptionLabel: 'Short description (optional)',
  descriptionPlaceholder: 'Classic and bespoke cocktails on the Lower East Side.',
  websiteLabel: 'Bar website (must match your account’s domain)',
  websitePlaceholder: 'https://attaboy.nyc',
  hoursLabel: 'Hours (optional)',
  hoursPlaceholder: 'Mo-Su 17:00-02:00',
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
  menuLinesLabel: 'Menu items (one drink per line, optional — ingredients)',
  menuLinesPlaceholder: 'Paper Plane — bourbon, Aperol, Amaro Nonino, lemon\nNegroni\nDry Martini',
  submit: 'Check domain and publish',
  needName: 'Enter your bar’s name first.',
  needWebsite: 'Enter your bar’s website so we can check its domain matches your account.',
  invalidWebsite: 'Website must start with https:// or http://.',
  invalidReservations: 'Reservations link must start with https:// or http://.',
  domainMismatch: (domain: string, did: string) =>
    `${domain} does not resolve to ${did}. Set your handle to ${domain} or serve your DID at https://${domain}/.well-known/atproto-did, then try again.`,
  domainCheckFailed: 'Could not check that domain right now. Try again in a moment.',
  publishFailed: 'Could not publish your venue record. Try again.',
  postcardNote:
    'Later: a second step will mail a postcard with a one-time code to confirm you are at that address.',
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
  elsewhereTitle: 'Send people to your menu',
  elsewhereLede: 'Your Cotidal page keeps each photographer’s name beside their photo. Rather than upload their photo somewhere else, link to the page:',
  google: 'Google: paste it as the menu link in your Business Profile.',
  osm: 'OpenStreetMap: add it to your bar as website:menu, if you have no menu page of your own.',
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

/**
 * `/p/<handle>` — someone's coordinate at a public URL, and, for a signed-in
 * visitor, theirs beside it. Two dots and the distance between them.
 */

/** One-page guest site, kept separate from the Cotidal map and claim page. */
export const barSite = {
  preview: 'Site preview',
  fictional: 'Fictional venue. No real address or reservations.',
  drinks: 'Drinks',
  visit: 'Plan a visit',
  hours: 'Hours',
  address: 'Address',
  reservations: 'Reservations',
  reserve: 'Reserve a seat',
  sampleReservations: 'In this example, seats at the bar are for walk-ins. Tables can be reserved on a live site.',
  match: 'Find my drink',
  matchHint: 'See which drinks on this menu fit your taste.',
  menuEmpty: 'The bar has not published a menu yet.',
  sampleName: (name: string) => `${name} (fictional)`,
  title: (name: string) => `${name} | Cotidal site preview`,
  builtWith: 'Built with Cotidal',
};
