import { account as accountCopy, connections, explore, nav, signOut } from './copy';
import { POURS_PARAM, POURS_RESET, publicMapPath, QUIZ_PARAM } from './atproto/paths';
import { viewHref } from './map/map-url';

/**
 * Every address a page links to, and the menu (`menuFor`). The footer is one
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
/** A bar's own site, drawn from its records: the address it gives out. */
export const barSiteHref = (actor: { handle: string | null; did: string }) => `${barsHref}/${encodeURIComponent(actor.handle ?? actor.did)}`;
/** The made-up bar's site (`sample-people.ts`). */
export const sampleBarHref = `${barsHref}/174rich.test`;
/** Cotidal's page about a bar: its menu on the map. */
export const venueHref = (actor: { handle: string | null; did: string }) => `/v/${encodeURIComponent(actor.handle ?? actor.did)}`;
/** The made-up bar's menu on the map. */
export const sampleMenuHref = '/v/174rich.test';
/** The map with a bar's published menu open. */
export const venueMapHref = (actor: { handle: string | null; did: string }) => `${mapHref}?venue=${encodeURIComponent(actor.handle ?? actor.did)}`;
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

/**
 * Every page that mounts an island and so carries the one sign-in sheet.
 * Inside the app, "Sign in" opens that sheet rather than sending the reader
 * back to the landing page's form; the island reads `?signin=1`. Everywhere
 * else the static form is the target, so it keeps working without JavaScript.
 */
const sheetPaths: string[] = [mapHref];

export const signInHref = (currentPath: string) =>
  sheetPaths.includes(currentPath) ? `${currentPath}?signin=1` : signIn.href;

/** The questions that place a coordinate: a state of the map's card (`startOverPath` clears the old one first). */
export const questionsHref = `${mapHref}?${QUIZ_PARAM}=1`;
/** The questions, from a drink: they finish (or, with a coordinate already, go straight) on that drink on the map. */
export const questionsForDrink = (slug: string) => `${viewHref(mapHref, { drink: slug })}&${QUIZ_PARAM}=1`;

/** The questions, from a bar's page: they finish on its published menu in the card (`?venue=`). */
export const questionsForVenue = (handle: string) => `${mapHref}?venue=${encodeURIComponent(handle)}&${QUIZ_PARAM}=1`;

/**
 * Your pours, from any page's menu: a member's are on their own link, a
 * guest's in the card, since only the device has them. A page that cannot
 * know who is reading links to the card, and the server sends a member on
 * (`src/pages/index.astro`).
 */
export const poursHref = (account: { kind: 'member'; did: string; handle: string | null } | { kind: 'guest' | 'unknown' }) =>
  account.kind === 'member' ? `${publicMapPath(account.handle ?? account.did)}#yours` : `${mapHref}?${POURS_PARAM}=1`;

/** Changing or clearing a member's taste, from the foot of Your pours; a guest's is in the card. */
export const resetHref = '/reset';
export const guestResetHref = `${mapHref}?${POURS_PARAM}=${POURS_RESET}`;

/** What may act for a member, and ending it: chat assistants, posting, Cotidal's own access. */
export const connectionsHref = '/connections';

/**
 * A link as written on the page at `currentPath`: on the front door, a link to
 * one of its own sections is that section's anchor alone, a jump down the page
 * rather than the same page loaded again.
 */
export const linkFrom = (currentPath: string, href: string) =>
  currentPath === frontDoorHref && href.startsWith(`${frontDoorHref}#`) ? href.slice(frontDoorHref.length) : href;

/** `/` is current only on itself: every path starts with it. */
export const isCurrent = (currentPath: string, match: string) =>
  match === mapHref ? currentPath === mapHref : currentPath.startsWith(match);

/** One row of the menu. Sign out is a form post, the rest are links. */
export type MenuItem = { label: string; current: boolean } & ({ href: string } | { signOut: true });

/**
 * The menu, the same on every page (`AccountMenu`): your pours, then what fits
 * who the server says is reading (`accountFor`), and signing in or out last.
 * The logo is the way to the map, so the menu has no row for it. A prerendered
 * page cannot know who is reading, and says Account rather than guess.
 */
export function menuFor(
  account: { kind: 'member'; did: string; handle: string | null } | { kind: 'guest' | 'unknown' },
  currentPath: string
): MenuItem[] {
  const pours = { href: poursHref(account), label: explore.yoursTitle, current: false };
  if (account.kind === 'member')
    return [
      pours,
      { href: connectionsHref, label: connections.title, current: isCurrent(currentPath, connectionsHref) },
      { signOut: true, label: signOut.action, current: false },
    ];
  // An anchor on the front door, never a page of its own, so never current.
  const guide = { href: linkFrom(currentPath, howItWorksHref), label: nav.howItWorks, current: false };
  return account.kind === 'guest'
    ? [pours, guide, { href: signInHref(currentPath), label: signIn.label, current: isCurrent(currentPath, signIn.href) }]
    : [pours, guide, { href: connectionsHref, label: accountCopy.neutral, current: false }];
}
