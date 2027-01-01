import { useMemo, useRef, useState } from 'react';
import { compare as compareCopy } from '@/lib/copy';
import { nameKey, brandSlug } from '@/lib/drinks/producers';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { PoursScreen } from '@/lib/map/map-url';
import { nameScores, hedonicsOf, ratedDrinkName } from '@/lib/palate/ratings';
import { entryFromDraft } from '@/lib/pours/pick-age';
import { resolveMapLayers } from '@/lib/views/map-layers';
import { asksOver, cardComesUp, isPlace, resolveScreens } from '@/lib/views/map-screen-view';
import { useBarView } from './useBarView';
import { useCardScroll } from './useCardScroll';
import { useExplore } from './useExplore';
import type { GuessArrival } from './useFirstGuess';
import { useHomeList } from './useHomeList';
import { useMapHistory } from './useMapHistory';
import { useOverlays } from './useOverlays';
import { usePlaces } from './usePlaces';
import { useRatePour } from './useRatePour';

/** The map's name for a drink that may have been rated under its brand's. */
const onMap = (name: string) => ratedDrinkName({ drink: { name } });

/** What the server read from the address, so the page is drawn with it open. */
export interface MapArrival {
  query: string;
  drink: string | null;
  brand: string | null;
  region: QuadrantId | null;
  venue: Venue | null;
  pours: PoursScreen | null;
  guess: GuessArrival;
  /** Who is on the map with them. */
  people: readonly string[];
}

/**
 * The whole of `/`, for `Explore.tsx` and the card to draw: what you know and
 * can do (`useExplore`), a pour being rated (`useRatePour`) and who else is on
 * the map (`useOverlays`), made into the screen the card shows, the lists on
 * it, and what the map draws. The taps here are the ones that reach across
 * those. The rules are `src/lib/views/map-screen-view.ts` and `map-layers.ts`.
 */
export function useMapScreen({
  register,
  member,
  arrival,
  tasteExpected,
}: {
  register: Register;
  member: { did: string; handle: string | null } | null;
  arrival: MapArrival;
  tasteExpected: boolean;
}) {
  const e = useExplore(register, member, arrival.query, arrival.drink, arrival.region, arrival.venue, tasteExpected, arrival.pours, arrival.brand, arrival.guess);
  const body = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);

  const ratePour = useRatePour({
    request: e.rate.request,
    isMember: e.isMember,
    profile: e.profile,
    setProfile: e.setProfile,
    pours: e.pours,
    ratings: e.ratings,
    start: e.start,
    side: e.side,
    reload: e.reload,
    barMenuFor: e.barMenuFor,
  });

  // What a pour just moved, while the reveal has the card: the map draws those drinks.
  const moved =
    ratePour.reveal && ratePour.lastPour
      ? { drinkName: onMap(ratePour.lastPour.drinkName), drinks: ratePour.effect?.drinks ?? [] }
      : null;

  const ratings = useMemo(() => {
    const visible = new Map(e.settled);
    if (ratePour.pendingPour) visible.set(onMap(ratePour.pendingPour.drinkName), { hedonic: ratePour.pendingPour.rating, source: 'pour' });
    return visible;
  }, [e.settled, ratePour.pendingPour]);
  const scores = useMemo(() => hedonicsOf(ratings), [ratings]);
  const ratedNames = useMemo(() => {
    const visible = nameScores(e.ratings);
    if (ratePour.pendingPour) visible.set(nameKey(ratePour.pendingPour.drinkName, onMap(ratePour.pendingPour.drinkName)), ratePour.pendingPour.rating);
    return visible;
  }, [e.ratings, ratePour.pendingPour]);

  const overlays = useOverlays({
    mySide: e.side,
    myGround: e.ground,
    myRated: scores,
    myLabel: member?.handle ? `@${member.handle}` : compareCopy.you,
    arrival: arrival.people,
  });

  const { home, showAll } = useHomeList(e, overlays);
  const barView = useBarView(e, overlays, scores, ratedNames, register);

  const showing = {
    rateRequest: e.rate.request,
    hasLastPour: !!ratePour.lastPour,
    moved: !!moved,
    selectedDrink: e.selectedDrink,
    venue: e.venue,
    region: e.region,
    knownOpen: e.known.open,
    poursOpen: e.poursOpen,
    waiting: e.waiting || (!e.cold && overlays.joining),
    cold: e.cold,
    hasRated: e.settled.size > 0,
  };
  const { mode, list, back, underPours } = resolveScreens(showing, e.name, e.barName);

  const layers = resolveMapLayers({
    moved,
    ground: e.ground,
    ratings,
    askedNames: mode.kind === 'known' ? (e.known.asked ?? []) : null,
    againstGround: overlays.againstGround,
    companionPoints: overlays.companionPoints,
    venueOpen: !!e.venue,
    menuPins: barView?.pins ?? [],
    menuEmpty: e.items.length === 0,
    searchFocus: e.searchFocus,
    searchShown: e.searchShown,
    screen: list,
    homePins: home.pins,
    overlayFocus: overlays.focusDrinks,
    comparedNames: overlays.comparedNames,
    region: e.region,
    regionFocus: e.regionFocus,
    regionShown: e.regionShown,
    selected: mode.kind === 'venue' ? (barView?.open ?? null) : e.selected,
    cold: e.cold,
    homeMenuNames: home.drinks.map((d) => d.name),
  });

  // Whether the menu was empty is as the bar was opened: the card stays up as drinks go in.
  const [arrived, setArrived] = useState({ key: mode.key, bare: false });
  if (arrived.key !== mode.key) setArrived({ key: mode.key, bare: mode.kind === 'venue' && !e.cold && e.items.length === 0 });
  const cardUp = cardComesUp({ kind: mode.kind, moved: !!moved, asked: e.up, bareMenu: arrived.bare, ledToKnown: e.known.fromChat > 0 || e.known.accepted });
  useCardScroll(mode.key, cardUp, card, body);

  const places = usePlaces();
  const placesOpen = places.place.open && isPlace(mode.kind);

  /** The two questions' answers cover the map: nothing they rank is shown until both are answered. */
  const asking = asksOver({ kind: mode.kind, asked: !!e.guess.step, pins: barView?.pins.length ?? 0, company: overlays.people.length > 0 });

  const closeRate = () => {
    const finished = ratePour.lastPour;
    ratePour.reset();
    e.memory.settle();
    e.rate.close(!!finished);
    e.setUp(false);
    if (finished?.bar && !finished.keepPick) {
      e.returnToBar(finished.bar, finished.barMenuBefore, onMap(finished.drinkName));
    }
  };

  const chooseDrink = (drinkName: string, as: string | null = null) => {
    places.setOpen(false);
    // On an open bar's menu, a drink opens there, in its row; its own card is a tap further.
    if (barView?.pins.some((pin) => pin.drink.name === drinkName)) {
      if (e.selected) e.closeDrink();
      e.setQuery('');
      return e.openLine(nameKey(as ?? undefined, drinkName));
    }
    // While it asks which drinks you know, one tapped on the map or found in the search is one more to rate.
    // One you have poured has a better rating than memory, so it opens as ever.
    if (mode.kind === 'known' && !e.lastPour.has(drinkName)) {
      e.setQuery('');
      return e.known.add(drinkName, as);
    }
    e.chooseDrink(drinkName, as);
  };

  /** Your pours, for a guest: over whatever the rating was opened from. */
  const showPours = () => {
    closeRate();
    e.openPours();
  };

  /** The next empty menu opens with the camera. */
  const [scan, setScan] = useState(false);
  const startMenu = (withScan = false) => {
    setScan(withScan);
    places.setOpen(false);
    e.openBar({ name: null });
  };

  /** One tap on a drink's card: a pour of it, at the open bar if there is one. */
  const quickRate = (drinkName: string, hedonic: number) => {
    const draft = e.rateDraftFor(drinkName);
    void ratePour.submit(entryFromDraft(draft, hedonic), draft.bar ? { draft } : undefined);
  };
  /** The same from memory, in place of any score drafted for it in Drinks you already know. */
  const rememberDrink = (drinkName: string, hedonic: number) => {
    e.known.clear(onMap(drinkName));
    void e.memory.remember([{ drinkName, hedonic }]);
  };

  // Back and Forward, through everything that opens on this screen.
  useMapHistory(
    {
      drink: e.selectedDrink?.slug ?? null,
      brand: e.brand && brandSlug(e.brand),
      region: e.region,
      pours: e.poursOpen,
      bar: e.barKey,
      known: e.known.open,
      rate: !!e.rate.request || !!ratePour.lastPour,
      places: placesOpen,
      type: overlays.drinkType,
      people: overlays.people,
    },
    (view) => {
      const logged = !!ratePour.lastPour;
      if (!view.rate && (e.rate.request || logged)) {
        ratePour.reset();
        e.memory.settle();
        e.rate.close(logged);
      } else if (view.rate && !e.rate.request) e.rate.reopen();
      places.setOpen(view.places);
      overlays.restore(view.type, view.people);
      e.restoreView(view);
    }
  );

  return {
    e,
    ratePour,
    overlays,
    home,
    /** The rest of home's drinks, listed and on the map. */
    showAll,
    barView,

    // The card
    card,
    body,
    mode,
    back,
    underPours,
    /** What a pour just did has the card. */
    reveal: !!moved,
    places,
    /** The list of places has the screen. */
    placesOpen,
    scan,
    asking,

    // The map
    layers,

    // Taps
    chooseDrink,
    closeRate,
    showPours,
    startMenu,
    quickRate,
    rememberDrink,
  };
}

export type MapScreenState = ReturnType<typeof useMapScreen>;
