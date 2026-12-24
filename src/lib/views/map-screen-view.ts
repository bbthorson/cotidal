import { compass, explore, known, quadrants } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { PoursScreen } from '@/lib/map/map-url';
import type { RateRequest } from '@/lib/pours/pour-draft';

export interface MapVenueSummary {
  name: string | null;
}

export type CardMode<V extends MapVenueSummary = MapVenueSummary> =
  | { kind: 'rate'; key: 'rate' | 'moved'; request: RateRequest }
  | { kind: 'drink'; key: string; drink: Drink }
  | { kind: 'venue'; key: string; venue: V }
  | { kind: 'region'; key: string; regionId: QuadrantId }
  | { kind: 'known'; key: 'known' }
  | { kind: 'pours'; key: 'pours' }
  | { kind: 'reset'; key: 'reset' }
  | { kind: 'waiting'; key: 'home' }
  | { kind: 'cold'; key: 'home' }
  | { kind: 'home'; key: 'home' };

/**
 * Resolves which screen the map's card shows, in strict priority order:
 * rating / moved reveal -> drink -> pours -> bar -> region -> waiting -> drinks you know -> cold -> home.
 * `waiting` is a coordinate still being read: neither asked for nor shown as missing.
 */
export function resolveCardMode<V extends MapVenueSummary>(input: {
  rateRequest: RateRequest | null;
  hasLastPour: boolean;
  moved: boolean;
  selectedDrink: Drink | null;
  venue: V | null;
  region: QuadrantId | null;
  knownOpen: boolean;
  poursOpen: PoursScreen | null;
  waiting: boolean;
  cold: boolean;
  hasRated: boolean;
}): CardMode<V> {
  if (input.hasLastPour || input.rateRequest) {
    return { kind: 'rate', key: input.moved ? 'moved' : 'rate', request: input.rateRequest ?? {} };
  }
  if (input.selectedDrink) return { kind: 'drink', key: `drink:${input.selectedDrink.name}`, drink: input.selectedDrink };
  if (input.poursOpen === 'reset') return { kind: 'reset', key: 'reset' };
  // With no coordinate and nothing rated there is no log to show: the cold state asks instead.
  if (input.poursOpen && (!input.cold || input.hasRated)) return { kind: 'pours', key: 'pours' };
  if (input.venue) return { kind: 'venue', key: `bar:${input.venue.name ?? ''}`, venue: input.venue };
  if (input.region) return { kind: 'region', key: `region:${input.region}`, regionId: input.region };
  if (input.waiting) return { kind: 'waiting', key: 'home' };
  if (input.knownOpen && !input.cold) return { kind: 'known', key: 'known' };
  if (input.cold) return { kind: 'cold', key: 'home' };
  return { kind: 'home', key: 'home' };
}

/**
 * A screen by its own title, for the way out of whatever is open over it: a
 * drink opened from a bar's menu goes back to that bar, by name.
 */
export function screenName(mode: CardMode, name: (drinkName: string) => string, bar: string | null): string {
  switch (mode.kind) {
    case 'drink':
      return name(mode.drink.name);
    case 'venue':
      return bar ?? compass.atMenu.homeTitle;
    case 'region':
      return quadrants.find((q) => q.id === mode.regionId)?.name ?? explore.backToStart;
    case 'known':
      return known.title;
    case 'pours':
      return explore.yoursTitle;
    default:
      return explore.backToStart;
  }
}
