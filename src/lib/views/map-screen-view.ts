import { chart, compass, explore, known, quadrants } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import { matchDrink } from '@/lib/drinks/search';
import { capMarks } from '@/lib/map/drawn';
import { quadrantFor, type QuadrantId } from '@/lib/map/coordinates';
import type { PoursScreen } from '@/lib/map/map-url';
import type { MenuPin } from '@/lib/views/bar-view';
import { NAMED_MOVED } from '@/lib/views/moved-view';
import type { RateRequest } from '@/lib/pours/pour-draft';
import type { SampledGround } from '@/lib/palate/overlays';

export interface MapVenueSummary {
  name: string | null;
}

export interface PourMoveSummary {
  drinkName: string;
  /** The other drinks that rose or fell with it, the most moved first. */
  drinks: readonly Drink[];
}

export type CardMode<V extends MapVenueSummary = MapVenueSummary> =
  | { kind: 'quiz'; key: 'quiz' }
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
 * quiz -> rating / moved reveal -> drink -> pours -> bar -> region -> waiting -> drinks you know -> cold -> home.
 * `waiting` is a coordinate still being read: neither asked for nor shown as missing.
 */
export function resolveCardMode<V extends MapVenueSummary>(input: {
  quizOpen: boolean;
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
  if (input.quizOpen) return { kind: 'quiz', key: 'quiz' };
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

export interface MapPointSpec {
  x: number;
  y: number;
  label: string;
  caption?: string;
  tone: 'yours' | 'theirs';
}

export interface MapLayersView {
  ground: SampledGround | null;
  against: SampledGround | null;
  points: MapPointSpec[] | undefined;
  pins: readonly MenuPin[] | null;
  focus: ReadonlySet<string> | null;
  emptyBar: boolean;
  selected: string | null;
  named: string[] | undefined;
}

/**
 * Pure view model for every layer `PalateMap` draws on `/`, from the active
 * quiz, reveal, bar, search, overlays, region, and home list state.
 */
export function resolveMapLayers(input: {
  quizOpen: boolean;
  quizGround: SampledGround | null;
  quizPoint: { x: number; y: number } | null;
  moved: PourMoveSummary | null;
  ground: SampledGround | null;
  /** The drinks asked about in Drinks you already know, while it has the card. */
  askedNames: readonly string[] | null;
  againstGround: SampledGround | null;
  companionPoints: MapPointSpec[] | undefined;
  venueOpen: boolean;
  /** The open menu's drinks, numbered as the card numbers them (`buildBarView`), and whether it has any lines at all. */
  menuPins: readonly MenuPin[];
  menuEmpty: boolean;
  /** The drinks to try next, numbered as the card numbers them, while they are what the card is about. */
  homePins: readonly MenuPin[] | null;
  searchFocus: ReadonlySet<string> | null;
  searchShown: readonly Drink[];
  overlayFocus: ReadonlySet<string> | null;
  comparedNames: string[] | null | undefined;
  region: QuadrantId | null;
  regionFocus: ReadonlySet<string> | null;
  regionShown: readonly Drink[];
  selected: string | null;
  cold: boolean;
  homeMenuNames: string[];
}): MapLayersView {
  const reveal = !!input.moved;
  const points: MapPointSpec[] | undefined = input.quizPoint
    ? [{ ...input.quizPoint, label: chart.youIn(quadrantFor(input.quizPoint.x, input.quizPoint.y).name), tone: 'yours' }]
    : reveal
      ? undefined
      : input.companionPoints;

  // A search shows what it found in place of the numbered drinks.
  const homePins = input.quizOpen || reveal || input.searchFocus ? null : input.homePins;
  const pins = input.venueOpen ? input.menuPins : homePins;
  // The reveal shows what it moved, in place of the staples; with nothing moved, the map stays as it was.
  const movedDrinks = input.moved && !input.quizOpen && !input.venueOpen ? input.moved.drinks : [];
  const movedFocus = movedDrinks.length > 0 ? new Set(capMarks(movedDrinks).map((d) => d.name)) : null;
  const focus = reveal ? movedFocus : !input.quizOpen && !pins ? (input.searchFocus ?? input.overlayFocus ?? input.regionFocus) : null;
  const selected = input.moved ? (matchDrink(input.moved.drinkName)?.name ?? null) : input.selected;
  const named =
    input.quizOpen || input.venueOpen
      ? undefined
      : reveal
        ? movedDrinks.slice(0, NAMED_MOVED).map((d) => d.name)
        : input.searchFocus
          ? input.searchShown.map((d) => d.name)
          : input.askedNames
            ? [...input.askedNames]
            : (input.comparedNames ?? (input.region ? input.regionShown.map((d) => d.name) : input.cold ? undefined : input.homeMenuNames));

  return {
    ground: input.quizOpen ? input.quizGround : input.ground,
    against: !input.quizOpen && !reveal ? input.againstGround : null,
    points,
    pins,
    focus,
    emptyBar: input.venueOpen && input.menuEmpty,
    selected,
    named,
  };
}
