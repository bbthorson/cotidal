import type { DrinkPick, OpenBar } from '../device-store';
import { isOpenBarFresh, pickedAt, venueFromSaved, type Venue } from '../drinks/open-bar';
import type { MenuPrice } from '../drinks/menu-price';
import { publishedMenuLines } from '../drinks/menu-rank';
import { cleanBarAccount } from '../pours/pour-draft';
import type { QuadrantId } from './coordinates';
import { POURS_PARAM } from '../atproto/paths';
import { readMapView, readMenuHandoff, venueParam } from './map-url';

/**
 * What the map does on arrival, after the server has drawn it: one thing, in
 * this order. A drink in the address (`?drink=`, not on a rating link) opens
 * its card; a menu handed over (`?menu=1`) opens it; a bar in the address
 * (`?venue=`) the server has already opened. Otherwise a bar opened in the
 * last few hours is opened again when this page was (`returning`: a reload, or
 * the browser's back; or from the questions, `?resume=1`), unless it was put away, a pick made somewhere else leads the card or the address asks for your pours. Anyone who came
 * to `/` by a link meant `/`, so there it is only offered. A stale one is
 * forgotten. A region in the address narrows the map whatever else happens.
 */
export type ArrivalAction =
  | { kind: 'drink'; drink: string }
  | { kind: 'open'; venue: Venue }
  | { kind: 'offer-bar'; bar: string | null }
  | { kind: 'forget-bar' }
  | { kind: 'none' };

export interface Arrival {
  region: QuadrantId | null;
  action: ArrivalAction;
}

export interface ArrivalContext {
  saved: OpenBar | null;
  pick: DrinkPick | null;
  returning: boolean;
  now?: number;
}

export function arrivalFor(params: URLSearchParams, context: ArrivalContext): Arrival {
  const { drink, region } = readMapView(params);
  return { region, action: actionFor(params, drink?.name ?? null, context) };
}

function actionFor(params: URLSearchParams, drink: string | null, { saved, pick, returning, now = Date.now() }: ArrivalContext): ArrivalAction {
  if (drink) return { kind: 'drink', drink };
  const handoff = readMenuHandoff(params);
  if (handoff) return { kind: 'open', venue: { name: handoff.bar, ...(handoff.items.length > 0 ? { initialLines: handoff.items } : {}) } };
  if (venueParam(params) || !saved) return { kind: 'none' };
  if (!isOpenBarFresh(saved.openedAt, now)) return { kind: 'forget-bar' };
  return returning && !saved.away && (!pick || pickedAt(pick, saved.name)) && !params.has(POURS_PARAM) ? { kind: 'open', venue: venueFromSaved(saved, true) } : { kind: 'offer-bar', bar: saved.name };
}

/** What `readPublicVenue` answers: a claimed bar's public venue record and menu. */
export interface PublishedVenue {
  status?: string;
  actor?: { did?: string } | null;
  venue?: {
    name: string;
    sharedPours?: boolean;
    menu?: { sections: { name?: string | null; items: { name: string; description: string | null; price?: MenuPrice | null }[] }[] } | null;
  };
}

/** A bar's published venue as the map opens it, or null when the read found none. */
export function venueFromPublished(data: PublishedVenue | null): Venue | null {
  if (!data || data.status !== 'ok' || !data.venue) return null;
  const initialLines = publishedMenuLines(data.venue.menu?.sections ?? []);
  const account = cleanBarAccount({ did: data.actor?.did, sharedPours: data.venue.sharedPours });
  return { name: data.venue.name, initialLines, ...(initialLines.length > 0 ? { published: initialLines } : {}), ...(account ? { account } : {}) };
}
