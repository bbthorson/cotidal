import { account as accountCopy, connections, explore, nav, signOut } from './copy';
import { KNOWN_PARAM, PLACED_PARAM, POURS_PARAM, POURS_RESET, publicMapPath, QUESTIONS_PATH, RESUME_PARAM } from './atproto/paths';
import { GUESS_PARAM, viewHref } from './map/map-url';

/**
 * Every address a page links to, and the menu (`menuFor`) or the link in its place (`signInLinkFor`). The footer is one
 * line and lists For bars alone: that is the supply side, a different product
 * from the drinker's app.
 *
 * There is no Drinks or Regions item: every drink is on the map, and opens
 * in its card with its whole entry; a region is a filter on the map
 * (`/?region=<id>`). A drink's own page (`drinkPagePath`) is for search
 * and for a link sent to someone, not for browsing.
 */
/** The app: the map and its card, at the one address (`src/pages/index.astro`). */
export const mapHref = '/';
/** The app outright, even for a first-time guest: Look around, on the front door. */
export const mapMenuHref = `${mapHref}?q=`;
/**
 * `/` is the front door for someone with nothing on the map, and the app for
 * everyone else; `?about=1` asks for the front door outright, so How it works
 * reaches it from inside the app too.
 */
export const FRONT_DOOR_PARAM = 'about';
export const frontDoorHref = `/?${FRONT_DOOR_PARAM}=1`;
export const howItWorksHref = `${frontDoorHref}#how-it-works`;
export const barsHref = '/bars';
/** The made-up bar (`sample-people.ts`). */
export const SAMPLE_BAR_HANDLE = '174rich.test';
/** A bar's own site, drawn from its records: the address it gives out. */
export const barSiteHref = (actor: { handle: string | null; did: string }) => `${barsHref}/${encodeURIComponent(actor.handle ?? actor.did)}`;
/** The made-up bar's site (`sample-people.ts`). */
export const sampleBarHref = `${barsHref}/${SAMPLE_BAR_HANDLE}`;
/** Cotidal's page about a bar: its menu on the map. */
export const venueHref = (actor: { handle: string | null; did: string }) => `/v/${encodeURIComponent(actor.handle ?? actor.did)}`;
/** The made-up bar's menu on the map. */
export const sampleMenuHref = `/v/${SAMPLE_BAR_HANDLE}`;
/** The map with a bar's published menu open. */
export const venueMapHref = (actor: { handle: string | null; did: string }) => `${mapHref}?venue=${encodeURIComponent(actor.handle ?? actor.did)}`;
/** The same, asking someone with no coordinate the two questions that rank it; `answer` is their first, given already. */
export const venueGuessHref = (actor: { handle: string | null; did: string }, answer?: number) => `${venueMapHref(actor)}&${GUESS_PARAM}=${answer ?? ''}`;
/** The front door's question: each answer goes on over the made-up bar's menu. */
export const sampleGuessHref = (answer: number) => venueGuessHref({ handle: SAMPLE_BAR_HANDLE, did: '' }, answer);
/** Pours patrons shared with a bar, as the bar or its staff read them; `?bar=<handle>` for staff. */
export const sharedPoursHref = '/bars/shared';
/** A drink on your map: the map's address (`map-url.ts`). */
/** A bar on Google Maps, found by its name. */
export const googleMapsHref = (bar: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(bar)}`;
/** A place in OpenStreetMap's editor, by its element id (`node/123`); null when it isn't one. */
export const osmEditHref = (osmId: string | undefined) => {
  const m = /^(node|way|relation)\/(\d+)$/.exec(osmId ?? '');
  return m ? `https://www.openstreetmap.org/edit?${m[1]}=${m[2]}` : null;
};
export const drinkMapHref = (slug: string) => viewHref(mapHref, { drink: slug });
/** A drink's own page: its entry, server-rendered and script-free, for search and for a link sent to someone. */
export const drinkPagePath = (slug: string) => `/drinks/${slug}`;

export const signIn = { href: '/sign-in', label: nav.signIn } as const;
/** Joins the sign-in page's button, at the foot of the card, to its form. */
export const signInFormId = 'sign-in-form';

/** The questions: they place a coordinate, or add to the one there (`startOverPath` replaces it). */
export const questionsHref = QUESTIONS_PATH;

/** What the questions can be on the way to: a drink, a region, a bar's published menu, the drinks a chat listed. */
const ON_THE_WAY_TO = ['drink', 'region', 'venue', KNOWN_PARAM];
function onTheWay(path: string, params: URLSearchParams): string | null {
  const kept = new URLSearchParams();
  for (const key of ON_THE_WAY_TO) {
    const value = params.get(key);
    if (value) kept.set(key, value);
  }
  return kept.size > 0 ? `${path}?${kept}` : null;
}
/** The questions, from the map at this address: they finish back on what it is about. */
export const questionsFrom = (params: URLSearchParams) => onTheWay(questionsHref, params) ?? questionsHref;
/** Where the questions at this address finish, or null when they were not on the way to anything. */
export const afterQuestions = (params: URLSearchParams) => onTheWay(mapHref, params);
/** The questions, from a drink: they finish (or, with a coordinate already, go straight) on that drink on the map. */
export const questionsForDrink = (slug: string) => viewHref(questionsHref, { drink: slug });
/** Rating several drinks you know, in the card. */
export const knownHref = `${mapHref}?${KNOWN_PARAM}=1`;
/** The map, from the reveal: its picks first, then the ask to rate a couple of drinks (`useKnownDrinks`). */
export const placedHref = `${mapHref}?${PLACED_PARAM}=1`;
/** Back to the menu left open on this device. */
export const resumeMenuHref = `${mapHref}?${RESUME_PARAM}=1`;
/** An empty menu, ready to fill in the card. */
export const newMenuHref = `${mapHref}?menu=1`;

/**
 * Your pours: a member's are on their own link, a guest's in the card, since
 * only the device has them. At a guest's address the server sends a member on
 * (`src/pages/index.astro`).
 */
export const poursHref = (account: { kind: 'member'; did: string; handle: string | null } | { kind: 'guest' }) =>
  account.kind === 'member' ? `${publicMapPath(account.handle ?? account.did)}#yours` : `${mapHref}?${POURS_PARAM}=1`;

/** Changing or clearing a member's taste, from the foot of Your pours; a guest's is in the card. */
export const resetHref = '/reset';
export const guestResetHref = `${mapHref}?${POURS_PARAM}=${POURS_RESET}`;

/** What may act for a member, and ending it: chat assistants, posting, Cotidal's own access. */
export const connectionsHref = '/connections';

/** `/` is current only on itself: every path starts with it. */
export const isCurrent = (currentPath: string, match: string) =>
  match === mapHref ? currentPath === mapHref : currentPath.startsWith(match);

/** The account menu's id: its button opens it by this, and the sheet for who is on the map shuts it. */
export const ACCOUNT_MENU_ID = 'account-menu';

/** One row of the menu. Sign out is a form post, the rest are links. */
export type MenuItem = { label: string; current: boolean } & ({ href: string } | { signOut: true });

/**
 * A member's menu, the same on every page (`AccountMenu`): your pours,
 * connections, and signing out last. The logo is the way to the map, so the
 * menu has no row for it.
 */
export const menuFor = (member: { did: string; handle: string | null }, currentPath: string): MenuItem[] => [
  { href: poursHref({ kind: 'member', ...member }), label: explore.yoursTitle, current: false },
  { href: connectionsHref, label: connections.title, current: isCurrent(currentPath, connectionsHref) },
  { signOut: true, label: signOut.action, current: false },
];

/**
 * The one link in the menu's place for anyone else: Sign in, which the
 * sign-in page itself leaves out. A prerendered page cannot know who is
 * reading, and says Account rather than guess.
 */
export const signInLinkFor = (kind: 'guest' | 'unknown', currentPath: string): { href: string; label: string } | null =>
  kind === 'unknown' ? { href: connectionsHref, label: accountCopy.neutral } : isCurrent(currentPath, signIn.href) ? null : signIn;
