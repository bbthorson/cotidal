import { chart } from '@/lib/copy';
import type { Drink, PlacedDrink } from '@/lib/drinks/data';
import { matchDrink } from '@/lib/drinks/search';
import { quadrantFor, type QuadrantId } from '@/lib/map/coordinates';
import { capMarks } from '@/lib/map/drawn';
import type { AnswersEffect } from '@/lib/palate/answers-effect';
import type { SampledGround } from '@/lib/palate/overlays';
import type { DrinkRating } from '@/lib/palate/ratings';
import { sampleFrames } from '@/lib/palate/sample-palate';
import type { MenuPin } from '@/lib/views/bar-view';
import type { CardMode } from '@/lib/views/map-screen-view';
import { NAMED_MOVED } from '@/lib/views/moved-view';

/**
 * What each page's map draws, all of it decided here (docs/design-system.md,
 * The one map): one function a page, each answering the `layers` that
 * `PalateMap` takes. A page with nothing of its own to show passes none, and
 * its map is the staples.
 */

export interface MapPointSpec {
  x: number;
  y: number;
  label: string;
  caption?: string;
  tone: 'yours' | 'theirs';
}

/** What a map draws. Anything absent is not drawn. */
export interface MapLayers {
  /** A taste, as shaded ground with contour lines. */
  ground?: SampledGround | null;
  /** The rating that speaks for each drink, by name: drawn as its mark, with the score. */
  ratings?: ReadonlyMap<string, DrinkRating>;
  /**
   * A palate told in steps, in place of `ground` and `ratings`: each frame's
   * ground and ratings, shown in turn (`.tide-frame`), the last held for
   * anyone who asks for less motion. The front door's sample.
   */
  frames?: readonly { ground: SampledGround; ratings: ReadonlyMap<string, DrinkRating> }[];
  /**
   * A second taste over the first, to compare them (`with=`): its high ground
   * as contour lines in terracotta and nothing else, so the two read apart:
   * the first as shaded ground, the second as lines over it.
   */
  against?: SampledGround | null;
  /**
   * The middle of a taste: where the questions placed you, settling when they
   * finish, and each person at a table. Terracotta is yours, forest is
   * someone else's.
   */
  points?: readonly MapPointSpec[];
  /** The card's list, numbered as it is there: a bar's menu, or what to try next. Null draws no numbers. */
  pins?: readonly MenuPin[] | null;
  /** The numbers go over the drinks drawn without them, not in their place: what to try next, not a menu. */
  over?: boolean;
  /**
   * A filter's drinks (a region, `type=`, `lens=explore`), capped by `capMarks`: drawn in place of
   * the staples. Null draws the staples. Your pours, the open drink and `named` are drawn either way.
   */
  focus?: ReadonlySet<string> | null;
  /** A bar is open and nothing is on its menu yet. */
  emptyBar?: boolean;
  /** The open drink, ringed. */
  selected?: string | null;
  /** More drinks to draw and label, after the selected one: a drink page's neighbours, your menu. */
  named?: readonly string[];
}

const namesOf = (drinks: readonly Drink[]) => drinks.map((d) => d.name);

/** The drinks a rating or more answers moved, in place of the staples, the most moved named; with none, the staples. */
const movedLayers = (drinks: readonly Drink[]) => ({
  focus: drinks.length > 0 ? new Set(namesOf(capMarks(drinks))) : null,
  named: namesOf(drinks.slice(0, NAMED_MOVED)),
});

/**
 * The questions (`/questions`): the ground the answers make, with what you have
 * rated on it, then where a first visit put you (`placed`) or the drinks more
 * answers moved (`effect`).
 */
export function questionsMapLayers(input: {
  ground: SampledGround | null;
  ratings: ReadonlyMap<string, DrinkRating>;
  placed: { x: number; y: number } | null;
  effect: AnswersEffect | null;
}): MapLayers {
  const { ground, ratings, placed, effect } = input;
  const moved = effect ? (effect.rose.length > 0 ? effect.rose : effect.fell) : [];
  return {
    ground,
    ratings,
    points: placed ? [{ x: placed.x, y: placed.y, label: chart.youIn(quadrantFor(placed.x, placed.y).name), tone: 'yours' }] : undefined,
    ...movedLayers(moved),
  };
}

/** Someone's map (`/p/<handle>`): their taste and ratings, and their menu named; compared, the comparison's drinks in place of the staples. */
export function personMapLayers(input: {
  ground: SampledGround | null;
  against: SampledGround | null;
  ratings: ReadonlyMap<string, DrinkRating>;
  selected: Drink | null;
  compared: readonly Drink[] | null;
  menu: readonly Drink[];
}): MapLayers {
  const { ground, against, ratings, selected, compared, menu } = input;
  return {
    ground,
    against,
    ratings,
    selected: selected?.name ?? null,
    focus: compared ? new Set(namesOf(compared)) : null,
    named: namesOf(compared ?? menu),
  };
}

/** A drink's page (`/drinks/<slug>`): the drink, and the drinks nearest it named. Nobody's taste. */
export const drinkMapLayers = (drink: Drink | null, neighbours: readonly { name: string }[]): MapLayers => ({
  selected: drink?.name ?? null,
  named: neighbours.map((n) => n.name),
});

/** A bar's menu for anyone (`/v/<handle>`): its drinks on the map, once each, numbered in the menu's own order. With none, the staples. */
export function menuMapLayers(menu: readonly (PlacedDrink | null | undefined)[]): MapLayers {
  const placed = new Map(menu.flatMap((d) => (d ? [[d.name, d] as const] : [])));
  return { pins: placed.size > 0 ? [...placed.values()].map((drink, i) => ({ drink, rank: i + 1, lead: false })) : null };
}

/** The front door: a made-up palate gaining ratings. */
export const sampleMapLayers = (): MapLayers => ({ frames: sampleFrames() });

export interface PourMoveSummary {
  drinkName: string;
  /** The other drinks that rose or fell with it, the most moved first. */
  drinks: readonly Drink[];
}

/**
 * The app (`/`), from the active reveal, bar, search, overlays, region and
 * home list.
 */
export function resolveMapLayers(input: {
  moved: PourMoveSummary | null;
  ground: SampledGround | null;
  ratings: ReadonlyMap<string, DrinkRating>;
  /** The drinks asked about in Drinks you already know, while it has the card. */
  askedNames: readonly string[] | null;
  againstGround: SampledGround | null;
  companionPoints: MapPointSpec[] | undefined;
  venueOpen: boolean;
  /** The open menu's drinks, numbered as the card numbers them (`buildBarView`), and whether it has any lines at all. */
  menuPins: readonly MenuPin[];
  menuEmpty: boolean;
  /** The screen the card shows, or the one under it while a drink is open. */
  screen: CardMode['kind'];
  /** The drinks to try next, numbered as the card numbers them. */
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
}): MapLayers {
  const reveal = !!input.moved;
  const points = reveal ? undefined : input.companionPoints;

  // Numbered on home, and under any drink opened from it, so opening one only adds its ring and name.
  // A search shows what it found in place of the numbered drinks.
  const homePins = input.screen !== 'home' || reveal || input.searchFocus ? null : input.homePins;
  const pins = input.venueOpen ? input.menuPins : homePins;
  // The reveal shows what it moved, in place of the staples; with nothing moved, the map stays as it was.
  const shown = movedLayers(input.moved && !input.venueOpen ? input.moved.drinks : []);
  // A bar's menu is all there is; what to try next is numbered on the map as it was.
  const over = !input.venueOpen && !!homePins;
  const focus = reveal ? shown.focus : !pins || over ? (input.searchFocus ?? input.overlayFocus ?? input.regionFocus) : null;
  const selected = input.moved ? (matchDrink(input.moved.drinkName)?.name ?? null) : input.selected;
  const named =
    input.venueOpen
      ? undefined
      : reveal
        ? shown.named
        : input.searchFocus
          ? input.searchShown.map((d) => d.name)
          : input.askedNames
            ? [...input.askedNames]
            : (input.comparedNames ?? (input.region ? input.regionShown.map((d) => d.name) : input.cold ? undefined : input.homeMenuNames));

  return {
    ground: input.ground,
    ratings: input.ratings,
    against: !reveal ? input.againstGround : null,
    points,
    pins,
    over,
    focus,
    emptyBar: input.venueOpen && input.menuEmpty,
    selected,
    named,
  };
}
