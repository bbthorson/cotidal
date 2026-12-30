import { useCallback, useEffect, useMemo, useState } from 'react';
import { drinkDatabase } from '@/lib/drinks/data';
import { clearOpenBar, clearPick, loadOpenBar, loadPick, savePick, type DrinkPick, type OpenBar } from '@/lib/device-store';
import type { Register } from '@/lib/drinks/register';
import { drinksOn, pickedAt, pickFor, rateRequestFor, venueFromSaved, type Venue } from '@/lib/drinks/open-bar';
import type { Remembered } from '@/lib/pours/recollections';
import type { PourDraft } from '@/lib/pours/pour-draft';
import { draftFromPick, pickAge } from '@/lib/pours/pick-age';
import { arrivalFor } from '@/lib/map/arrival';
import type { OpenView } from '@/lib/map/map-history';
import { venueParam, type PoursScreen } from '@/lib/map/map-url';
import { askMenu } from '@/lib/drinks/ask';
import { drinkOf, matchDrink } from '@/lib/drinks/search';
import { nameKey, brandOf } from '@/lib/drinks/producers';
import { neutralProfile } from '@/lib/palate/guest-palate';
import { quadrantIdFor, type QuadrantId } from '@/lib/map/coordinates';
import { capMarks } from '@/lib/map/drawn';
import { RESUME_PARAM } from '@/lib/atproto/paths';
import { takeParam } from '@/lib/utils';
import { useFirstGuess, type GuessArrival } from '@/hooks/useFirstGuess';
import { useOpenBar } from '@/hooks/useOpenBar';
import { useRateSheet } from '@/hooks/useRateSheet';
import { useSearch } from '@/hooks/useSearch';
import { useKnownDrinks } from '@/hooks/useKnownDrinks';
import { useRemember } from '@/hooks/useRemember';
import { useTaste } from '@/hooks/useTaste';

/** With the first of two answers in: nothing they may avoid is settled. */
const NOTHING_SETTLED = { smoke: true, bitter: true, anise: true };

/** Whether this page was open before, and is again (a reload, the browser's back), not come to by a link. */
const cameBack = () => {
  const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return nav?.type === 'reload' || nav?.type === 'back_forward';
};

/**
 * Everything the map screen knows and can do; `useMapScreen` makes the screen from it.
 * One screen in place of Compass and Your map, put together from narrower
 * hooks: your taste (`useTaste`), the search (`useSearch`), the bar open on
 * the map (`useOpenBar`) and rating in the card (`useRateSheet`). What this
 * hook holds itself is what the card is about (a drink, a region, your pours)
 * and the taps that reach across them: opening a bar closes the drink and
 * clears the search, a drink opened from the search closes back onto it, a pick
 * at a bar leaves its menu open. The rules live in `src/lib`.
 *
 * Each component takes only what it draws, as a `Pick` of `Explore`.
 *
 * The address carries what was asked for on arrival (`arrivalFor`): `?q=`
 * (the header's search, which works without script), `?drink=<slug>` (from a
 * drink entry), `?menu=1` (a menu in hand), `?venue=<handle>` (a bar's
 * published menu), `?pours=1` (a guest's pours), and `?rate=` / `?draft=1` (`useRateSheet`).
 */
export function useExplore(
  register: Register,
  member: { did: string; handle: string | null } | null,
  initialQuery = '',
  /** The drink the address opens (`?drink=`), as the server read it, so the page is drawn with its card open. */
  initialDrink: string | null = null,
  /** The region the address narrows the map to (`?region=`), as the server read it. */
  initialRegion: QuadrantId | null = null,
  /** The bar the address opens (`?venue=`), as the server read it, so the page is drawn with its menu. */
  initialVenue: Venue | null = null,
  /** Whether the server expects a coordinate to be read (`readerHasTaste`). */
  tasteExpected = false,
  /** The address opens on your pours (`?pours=`). */
  initialPours: PoursScreen | null = null,
  /** The brand the drink in the address opens as (`?brand=`). */
  initialBrand: string | null = null,
  /** The two questions asked over a menu, as the page brings them. */
  initialGuess: GuessArrival | null = null
) {
  const [drafts, setDrafts] = useState<readonly Remembered[]>([]);
  // A chat's drinks, rated by someone who skipped the questions: the centre stands in for a coordinate until they are saved.
  const [fromCentre, setFromCentre] = useState(false);
  const guess = useFirstGuess(initialGuess);
  const taste = useTaste(register, member, drafts, tasteExpected, fromCentre ? neutralProfile : guess.meanwhile);
  const { name, profile, history, ratings, terrainStart } = taste;
  const memory = useRemember(taste.remember, taste.side);
  const { remember: keep, setProfile } = taste;
  const saveKnown = useCallback(
    async (rated: readonly Remembered[]) => {
      const error = await keep(rated);
      if (error === null && fromCentre) setProfile(neutralProfile);
      return error;
    },
    [keep, setProfile, fromCentre]
  );
  const known = useKnownDrinks({ drafts, setDrafts, side: taste.side, loaded: taste.pours !== null || !!taste.accountIssue, save: saveKnown });
  useEffect(() => {
    if (!known.open) setFromCentre(false);
  }, [known.open]);
  const rate = useRateSheet();
  const search = useSearch(initialQuery, history, taste.scored, register);
  const bar = useOpenBar(register, profile, ratings, terrainStart, taste.isMember, initialVenue);
  const { setQuery } = search;

  // ---- What the card is about ------------------------------------------------------------
  const [selected, setSelected] = useState<string | null>(initialDrink);
  // The brand it was opened as, for as long as that drink is the one open: what a rating of it is kept under.
  const [openedAs, setOpenedAs] = useState({ drink: initialDrink, brand: initialBrand });
  const brand = selected !== null && openedAs.drink === selected ? openedAs.brand : null;
  // A region is a filter on the map (`?region=`): it washes the region and names its drinks; a drink opened from it comes back to it.
  const [region, setRegion] = useState<QuadrantId | null>(initialRegion);
  const [hover, setHover] = useState<string | null>(null);
  const [poursOpen, setPoursOpen] = useState<PoursScreen | null>(initialPours);
  const [up, setUp] = useState(false);
  // Bumped when a pick is kept, so the waiting strip reads the device again.
  const [pickVersion, setPickVersion] = useState(0);

  // The drink picked and not rated yet, as the device keeps it: read again when a pick or a rating may have changed it.
  const [kept, setKept] = useState<DrinkPick | null>(null);
  useEffect(() => setKept(loadPick()), [pickVersion, rate.version, bar.venue]);

  // A bar put away and still kept on the device: the list of places offers it.
  const [lastBar, setLastBar] = useState<OpenBar | null>(null);

  const { open: openVenue } = bar;
  // The questions are about the menu they were asked over.
  const { close: closeGuess } = guess;
  const openBar = useCallback(
    (next: Venue) => {
      openVenue(next);
      closeGuess();
      setLastBar(null);
      setPoursOpen(null);
      setSelected(null);
      setQuery('');
      setUp(false);
    },
    [openVenue, closeGuess, setQuery]
  );
  /** The whole map again: the bar is put away, a tap from coming back. */
  const leaveBar = () => {
    setLastBar(bar.putAway());
    closeGuess();
    setSelected(null);
    setQuery('');
  };
  const reopenBar = () => {
    const saved = loadOpenBar();
    if (saved) openBar(venueFromSaved(saved, true));
    setLastBar(null);
  };
  const chooseDrink = (drinkName: string, as: string | null = null) => {
    const next = selected === drinkName && (as === null || as === brand) ? null : drinkName;
    setOpenedAs({ drink: next, brand: as });
    // A search stays as it was, answer and all: the drink closes back onto what it found.
    setSelected(next);
    setPoursOpen(null);
    setUp(false);
  };
  const closeDrink = () => {
    setSelected(null);
  };
  const openRegion = (id: QuadrantId | null) => {
    setRegion(id);
    setPoursOpen(null);
    setSelected(null);
    setQuery('');
  };
  const openPours = (screen: PoursScreen = 'log') => {
    setPoursOpen(screen);
    setSelected(null);
    setUp(false);
  };
  /** Put them away; from resetting, back to the log. */
  const closePours = () => setPoursOpen(poursOpen === 'reset' ? 'log' : null);

  /** After rating a pour at a bar, return to that bar's re-ranked menu and name which drink rose. */
  const { restore } = bar;
  const returnToBar = useCallback(
    (targetBar: string, before: readonly string[] | undefined, ratedDrink: string): boolean => {
      if (!restore(targetBar, before, ratedDrink)) return false;
      setSelected(null);
      setQuery('');
      setUp(false);
      return true;
    },
    [restore, setQuery]
  );

  /** The browser's Back and Forward: what was open at that step, open again. */
  const restoreView = (view: OpenView) => {
    const drink = view.drink ? drinkOf({ slug: view.drink, name: view.drink }) : null;
    setSelected(drink?.name ?? null);
    setOpenedAs({ drink: drink?.name ?? null, brand: brandOf(view.brand, drink) });
    setRegion(view.region);
    setPoursOpen(view.pours);
    setUp(false);
    if (view.known !== known.open) (view.known ? known.start : known.leave)();
    if (view.bar === bar.barKey) return;
    closeGuess();
    if (view.bar === null) setLastBar(bar.putAway());
    else if (bar.openAgain(view.bar)) setLastBar(null);
    // A bar's own menu that this page never had: the server draws it.
    else if (venueParam(new URLSearchParams(window.location.search))) window.location.reload();
  };

  // Arrivals (`arrivalFor`): ?drink=<slug>, ?menu=1, or a fresh open bar. The server opened ?venue=.
  useEffect(() => {
    const { region: regionId, action } = arrivalFor(new URLSearchParams(window.location.search), {
      saved: loadOpenBar(),
      pick: loadPick(),
      returning: takeParam(RESUME_PARAM) || cameBack(),
    });
    if (regionId) setRegion(regionId);
    switch (action.kind) {
      case 'drink':
        setSelected(action.drink);
        return;
      case 'open':
        openBar(action.venue);
        return;
      case 'forget-bar':
        clearOpenBar();
        return;
      case 'offer-bar':
        setLastBar(loadOpenBar());
        return;
    }
  }, [openBar]);

  // A rating request (a tap on Rate this, a pick, ?rate=, a chat's draft) opens the card on it.
  useEffect(() => {
    if (rate.request) setUp(true);
  }, [rate.request]);

  const selectedDrink = selected ? drinkDatabase.find((d) => d.name === selected) ?? null : null;

  /** Keep a drink as the pick, waiting to be rated: at the bar that is open, whose menu stays, or with no bar. */
  const pick = (drinkName: string) => {
    savePick(pickFor(drinkName, bar.venue, bar.barName));
    setPickVersion((v) => v + 1);
    setSelected(null);
    setQuery('');
    bar.openLine(null);
    setUp(false);
  };
  /** The pick made on the open menu, while it is fresh enough to be in hand. */
  const pickHere = bar.venue && kept && pickedAt(kept, bar.barName) && !pickAge(kept.pickedAt)?.stale ? kept : null;
  /** Rate it: the form on its draft. */
  const ratePick = () => {
    const draft = pickHere && draftFromPick(pickHere);
    if (draft) rate.open({ drink: draft.drink, draft });
  };
  const dropPick = () => {
    clearPick();
    setPickVersion((v) => v + 1);
  };
  /** Rate this: the full form on the drink, at the open bar; `elsewhere` leaves the place to be said. */
  const rateDrink = (drinkName: string, opts?: { openDetail?: boolean; elsewhere?: boolean }) =>
    rate.open(opts?.elsewhere ? { drink: drinkName } : { ...rateRequestFor(drinkName, bar.venue, bar.barName), ...(opts?.openDetail ? { openDetail: true } : {}) });
  /** What a one-tap rating of a drink says of where it was had: the open bar's draft, or the drink alone (at home). */
  const rateDraftFor = (drinkName: string): PourDraft => rateRequestFor(drinkName, bar.venue, bar.barName).draft ?? { drink: drinkName };

  // A region is a filter: the card lists all its drinks; the map draws as many as it can show (`capMarks`).
  const regionDrinks = useMemo(
    () => (region ? drinkDatabase.filter((d) => quadrantIdFor(d.x, d.y) === region).sort((a, b) => name(a.name).localeCompare(name(b.name))) : []),
    [region, name]
  );
  const regionShown = useMemo(() => capMarks(regionDrinks), [regionDrinks]);
  const regionFocus = useMemo<ReadonlySet<string> | null>(() => (region ? new Set(regionShown.map((d) => d.name)) : null), [region, regionShown]);

  /** The open menu's drinks that fit what was asked; null when nothing was. */
  const { asked } = search;
  const menuAsked = useMemo(() => (asked?.ask ? askMenu(asked.ask, bar.placed, register) : null), [asked, bar.placed, register]);

  const { open: _open, openAgain: _openAgain, putAway: _putAway, restore: _restore, ...openBarState } = bar;
  return {
    ...taste,
    rough: guess.meanwhile && taste.unplaced ? NOTHING_SETTLED : taste.rough,
    ...search,
    ...openBarState,
    menuAsked,
    /** The two questions over an open menu; `step` is null when none is being asked. */
    guess: {
      ...guess,
      step: taste.unplaced && bar.venue ? guess.step : null,
      answer: (option: number) => guess.answer(option, taste.place),
      retry: () => guess.retry(taste.place),
    },
    hover,
    setHover,

    // The card
    up,
    setUp,
    selected,
    selectedDrink,
    brand,
    chooseDrink,
    closeDrink,
    region,
    regionDrinks,
    regionShown,
    regionFocus,
    openRegion,
    returnToBar,
    openBar,
    lastBar: lastBar && { ...lastBar, drinks: drinksOn(lastBar) },
    reopenBar,
    leaveBar,
    pick,
    /** Which line of the menu it is (`lineKey`). */
    picked: pickHere ? nameKey(pickHere.drink, matchDrink(pickHere.drink)?.name ?? pickHere.drink) : null,
    ratePick,
    dropPick,
    rateDrink,
    rateDraftFor,
    memory,
    known,
    /** The chat's drinks, without the questions. */
    rateFromCentre: () => setFromCentre(true),
    drafts,
    pickVersion: pickVersion + rate.version,
    rate,

    // You
    poursOpen,
    openPours,
    closePours,
    restoreView,
  };
}

export type Explore = ReturnType<typeof useExplore>;
