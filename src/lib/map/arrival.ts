import type { OpenBar } from '../device-store';
import { isOpenBarFresh, venueFromSaved, type Venue } from '../drinks/open-bar';
import type { MenuPrice } from '../drinks/menu-price';
import { publishedMenuLines } from '../drinks/menu-rank';
import { cleanBarAccount } from '../pours/pour-draft';
import type { QuadrantId } from './coordinates';
import { readMapView, readMenuHandoff } from './map-url';

/**
 * What the map does on arrival, after the server has drawn it: one thing, in
 * this order. A drink in the address (`?drink=`, not on a rating link) opens
 * its card; a menu handed over (`?menu=1`) or a bar's published menu
 * (`?venue=<handle>`) opens the bar; otherwise a bar opened in the last few
 * hours opens again, unless a waiting pick leads the card, and one that has
 * gone stale is forgotten. A region in the address narrows the map whatever
 * else happens.
 */
export type ArrivalAction =
  | { kind: 'drink'; drink: string }
  | { kind: 'open'; venue: Venue }
  | { kind: 'fetch-venue'; handle: string }
  | { kind: 'forget-bar' }
  | { kind: 'none' };

export interface Arrival {
  region: QuadrantId | null;
  action: ArrivalAction;
}

export function arrivalFor(params: URLSearchParams, saved: OpenBar | null, hasPick: boolean, now = Date.now()): Arrival {
  const { drink, region } = readMapView(params);
  return { region, action: actionFor(params, drink?.name ?? null, saved, hasPick, now) };
}

function actionFor(params: URLSearchParams, drink: string | null, saved: OpenBar | null, hasPick: boolean, now: number): ArrivalAction {
  if (drink) return { kind: 'drink', drink };
  const handoff = readMenuHandoff(params);
  if (handoff) return { kind: 'open', venue: { name: handoff.bar, ...(handoff.items.length > 0 ? { initialLines: handoff.items } : {}) } };
  const handle = params.get('venue')?.trim();
  if (handle) return { kind: 'fetch-venue', handle };
  if (!saved) return { kind: 'none' };
  if (!isOpenBarFresh(saved.openedAt, now)) return { kind: 'forget-bar' };
  return hasPick ? { kind: 'none' } : { kind: 'open', venue: venueFromSaved(saved, true) };
}

/** What `/api/venue` answers: a claimed bar's public venue record and menu. */
export interface PublishedVenue {
  status?: string;
  actor?: { did?: string };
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
