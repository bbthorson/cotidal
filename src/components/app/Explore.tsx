import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { QuestionStep } from '@/lib/palate/question-step';
import { accountRead, apiErrors, compass, compare as compareCopy, explore, known, overlays as overlayCopy, publicMap, reveal as quizCopy, taste } from '@/lib/copy';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { Register } from '@/lib/drinks/register';
import { neutralProfile } from '@/lib/palate/guest-palate';
import type { DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { RegionEntryData } from '@/lib/map/region-entry';
import { DRINK_TYPES } from '@/lib/views/home-view';
import { resolveCardMode, resolveMapLayers, screenName, type CardMode } from '@/lib/views/map-screen-view';
import { rememberedLine } from '@/lib/views/moved-view';
import { poursHref } from '@/lib/site-nav';
import { cn } from '@/lib/utils';
import { useExplore } from '@/hooks/useExplore';
import { useBarView } from '@/hooks/useBarView';
import { useHomeList } from '@/hooks/useHomeList';
import { useOverlays } from '@/hooks/useOverlays';
import { useQuizOverlay } from '@/hooks/useQuizOverlay';
import { useRatePour } from '@/hooks/useRatePour';
import { useAccountOnDevice } from '@/hooks/useAccountOnDevice';
import { useCardScroll } from '@/hooks/useCardScroll';
import { CardFind, CardScreen, type Place } from './CardScreen';
import { ColdState, coldPlaces } from './ColdState';
import { DrinkPanel } from './DrinkPanel';
import { HomePanel, TablePicks } from './HomePanel';
import { KnownDrinks } from './KnownDrinks';
import { MapScreen } from './MapScreen';
import { MenuView } from './MenuView';
import { PalateMap } from './PalateMap';
import { People } from './People';
import { PlacePicker } from './PlacePicker';
import { QuizCard } from './QuizCard';
import { RatePanel } from './RatePanel';
import { RegionPanel } from './RegionPanel';
import { SearchBox } from './SearchBox';
import { WaitingPick } from './WaitingPick';
import { entryFromDraft } from '@/lib/pours/pick-age';
import { hedonicsOf } from '@/lib/palate/ratings';
import { YourPours } from './YourPours';
import { GuestReset } from './GuestReset';
import type { PoursScreen } from '@/lib/map/map-url';
import { Loading } from './ui';
import type { Venue } from '@/lib/drinks/open-bar';

/** The screens that are a list to find something in, and those of them whose title is the place it is for. */
const LISTS: ReadonlySet<CardMode['kind']> = new Set(['waiting', 'cold', 'home', 'venue', 'region', 'known']);
const PLACES: ReadonlySet<CardMode['kind']> = new Set(['waiting', 'home', 'venue']);
/** A menu longer than this is worth searching; a shorter one is read. */
const LONG_MENU = 12;

/**
 * The app, on one screen: your map fixed in place as the background, and one
 * card for everything else. With a coordinate its title is where you are
 * choosing (anywhere, or a bar), and the list under it is the map's pins. State lives in hooks (`useExplore`, `useOverlays`, `useQuizOverlay`,
 * `useRatePour`, `useCardScroll`); screen and map-layer resolution live in
 * `src/lib/views/map-screen-view.ts`.
 */
function ExploreContent({
  register,
  signInEnabled,
  member,
  publicFeedDrink,
  initialQuery,
  initialEntry,
  initialDrink,
  initialRegion,
  initialVenue,
  initialQuiz,
  firstQuestion,
  tasteExpected,
  initialPours,
  bar,
  barAccount,
}: {
  register: Register;
  signInEnabled: boolean;
  member: { did: string; handle: string | null } | null;
  publicFeedDrink?: string;
  initialQuery: string;
  initialEntry: DrinkEntryData | null;
  initialDrink: string | null;
  initialRegion: { id: QuadrantId; entry: RegionEntryData } | null;
  initialVenue: Venue | null;
  initialQuiz: boolean;
  firstQuestion: QuestionStep;
  tasteExpected: boolean;
  initialPours: PoursScreen | null;
  bar?: ReactNode;
  barAccount?: ReactNode;
}) {
  const e = useExplore(register, member, initialQuery, initialEntry?.name ?? initialDrink, initialRegion?.id ?? null, initialVenue, tasteExpected, initialPours);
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
      ? { drinkName: ratePour.lastPour.drinkName, drinks: ratePour.effect?.drinks ?? [] }
      : null;
  const reveal = !!moved;

  const quiz = useQuizOverlay(e.profile, e.forgetProfile, initialQuiz);
  const ratings = useMemo(() => {
    const visible = new Map(e.settled);
    if (ratePour.pendingPour) visible.set(ratePour.pendingPour.drinkName, { hedonic: ratePour.pendingPour.rating, source: 'pour' });
    return visible;
  }, [e.settled, ratePour.pendingPour]);
  const scores = useMemo(() => hedonicsOf(ratings), [ratings]);

  const overlays = useOverlays({
    mySide: e.side,
    myGround: e.ground,
    myRated: scores,
    myLabel: member?.handle ? `@${member.handle}` : compareCopy.you,
  });

  const home = useHomeList(e, overlays);
  const barView = useBarView(e, overlays, scores, register);

  const showing = {
    quizOpen: quiz.open,
    rateRequest: e.rate.request,
    hasLastPour: !!ratePour.lastPour,
    moved: reveal,
    selectedDrink: e.selectedDrink,
    venue: e.venue,
    region: e.region,
    knownOpen: e.known.open,
    poursOpen: e.poursOpen,
    waiting: e.waiting,
    cold: e.cold,
    hasRated: e.settled.size > 0,
  };
  const mode = resolveCardMode(showing);
  /** The screen under the one that is open, by name: where its way out goes. */
  const back = screenName(
    resolveCardMode({ ...showing, rateRequest: null, hasLastPour: false, moved: false, selectedDrink: mode.kind === 'drink' ? null : e.selectedDrink }),
    e.name,
    e.barName
  );
  /** Your pours open over any of them but a drink. */
  const under = screenName(resolveCardMode({ ...showing, poursOpen: null }), e.name, e.barName);
  /** With no coordinate, home has no places to choose from, but the bar last open is a tap away. */
  const lastBar = e.lastBar ? { label: e.lastBar.name ?? compass.atMenu.homeTitle, onBack: e.reopenBar } : undefined;

  // The drinks to try next are pinned while the card lists them, and under one opened from there.
  const listing = mode.kind === 'drink' ? resolveCardMode({ ...showing, selectedDrink: null }) : mode;
  const homePins = listing.kind === 'home' && (mode.kind === 'home' || home.pins?.some((p) => p.drink.name === e.selected)) ? home.pins : null;

  const layers = resolveMapLayers({
    quizOpen: quiz.open,
    quizGround: quiz.ground,
    quizPoint: quiz.point,
    moved,
    ground: e.ground,
    askedNames: mode.kind === 'known' ? (e.known.asked ?? []) : null,
    againstGround: overlays.againstGround,
    companionPoints: overlays.companionPoints,
    venueOpen: !quiz.open && !!e.venue,
    menuPins: barView?.pins ?? [],
    menuEmpty: e.items.length === 0,
    searchFocus: e.searchFocus,
    searchShown: e.searchShown,
    homePins,
    overlayFocus: overlays.focusDrinks,
    comparedNames: overlays.comparedNames,
    region: e.region,
    regionFocus: e.regionFocus,
    regionShown: e.regionShown,
    selected: mode.kind === 'venue' ? (barView?.open ?? null) : e.selected,
    cold: e.cold,
    homeMenuNames: home.drinks.map((d) => d.name),
  });

  // A chat's list opens on its first drink's scores, which on a phone the map would push out of sight.
  const cardUp = !moved && (e.up || mode.kind === 'rate' || (mode.kind === 'known' && e.known.fromChat > 0));
  useCardScroll(mode.key, cardUp, card, body);

  const closeRate = () => {
    const finished = ratePour.lastPour;
    ratePour.reset();
    e.memory.settle();
    e.rate.close();
    e.setUp(false);
    if (finished?.bar && !finished.keepPick) {
      e.returnToBar(finished.bar, finished.barMenuBefore, finished.drinkName);
    }
  };

  const chooseDrink = (drinkName: string) => {
    setPlacesOpen(false);
    // On an open bar's menu, a drink opens there, in its row; its own card is a tap further.
    if (barView?.pins.some((pin) => pin.drink.name === drinkName)) {
      if (e.selected) e.closeDrink();
      e.setQuery('');
      return e.openLine(drinkName);
    }
    // While it asks which drinks you know, one tapped on the map or found in the search is one more to rate.
    // One you have poured has a better rating than memory, so it opens as ever.
    if (mode.kind === 'known' && !e.lastPour.has(drinkName)) {
      e.setQuery('');
      return e.known.add(drinkName);
    }
    e.chooseDrink(drinkName);
  };

  /** Your pours, for a guest: over whatever the rating was opened from. */
  const showPours = () => {
    closeRate();
    e.openPours();
  };

  const [placesOpen, setPlacesOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  /** The next empty menu opens with the camera. */
  const [scan, setScan] = useState(false);

  const startMenu = (withScan = false) => {
    setScan(withScan);
    setPlacesOpen(false);
    e.openBar({ name: null });
  };
  /** The way to a menu: a member's opens the camera with it, and a guest, who can't scan, adds one. */
  const newMenu = (
    <button type="button" onClick={() => startMenu(e.isMember)} className="btn btn-primary w-full">
      {e.isMember ? compass.atMenu.scan : compass.atMenu.start}
    </button>
  );

  // The list of places takes the screen's place, title and all: focus stays on the title.
  const placeButton = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (toggled.current) placeButton.current?.focus({ preventScroll: true });
    toggled.current = false;
  }, [placesOpen]);
  const place: Place = {
    open: placesOpen,
    onToggle: () => {
      toggled.current = true;
      setPlacesOpen(!placesOpen);
    },
    buttonRef: placeButton,
  };

  // How the open drink's rating from memory went, when that was the last thing tapped.
  const memory = e.selectedDrink && e.memory.last?.ratings.some((r) => r.drinkName === e.selectedDrink?.name) ? e.memory.last : null;

  let content: ReactNode;
  switch (mode.kind) {
    case 'quiz':
      content = (
        <QuizCard
          firstQuestion={firstQuestion}
          onBelief={quiz.setBelief}
          onPoint={quiz.setPoint}
          onAnswered={quiz.markAnswered}
          saveAccountQuiz={member ? e.quizSave.submit : undefined}
          saving={e.quizSave.saving}
          resumeMenu={!!e.venue}
          onDone={(finished, pickFromMenu) => {
            if (!member) e.setProfile(finished);
            if (pickFromMenu && !e.venue) startMenu();
            quiz.closeQuiz();
            // The questions may have been asked from an address that holds your pours: they are done with.
            if (e.poursOpen) e.leavePours();
            // On to filling in the map, unless they came for a drink, a region or a menu: then that is next.
            if (!pickFromMenu && !e.venue && !e.selectedDrink && !e.region) e.known.start();
          }}
          onSkip={quiz.closeQuiz}
        />
      );
      break;
    case 'rate':
      content = (
        <RatePanel
          request={mode.request}
          publicFeedDrink={publicFeedDrink}
          ratePour={ratePour}
          back={back}
          onClose={closeRate}
          poursHref={poursHref(member ? { kind: 'member', ...member } : { kind: 'guest' })}
          onPours={member ? undefined : showPours}
          register={register}
          isMember={e.isMember}
          setProfile={e.setProfile}
        />
      );
      break;
    case 'drink':
      content = (
        <DrinkPanel
          drink={mode.drink}
          initialEntry={initialEntry}
          register={e.register}
          name={e.name}
          cold={e.cold}
          side={e.side}
          reason={e.reasonFor(mode.drink)}
          lastPour={e.lastPour.get(mode.drink.name)}
          recalled={e.recalled.get(mode.drink.name)}
          venue={e.venue}
          back={back}
          onClose={e.closeDrink}
          onChooseDrink={e.chooseDrink}
          onRate={e.rateDrink}
          onQuickRate={(drinkName, hedonic) => {
            const draft = e.rateDraftFor(drinkName);
            void ratePour.submit(entryFromDraft(draft, hedonic), draft.bar ? { draft } : undefined);
          }}
          onRemember={(drinkName, hedonic) => {
            e.known.clear(drinkName);
            void e.memory.remember([{ drinkName, hedonic }]);
          }}
          remembered={memory && !memory.error ? rememberedLine(e.memory.effect, mode.drink.name, memory.ratings[0].hedonic, e.name) : null}
          ratingPlace={e.rateDraftFor(mode.drink.name).bar ?? null}
          isMember={e.isMember}
          submitting={ratePour.submitting || e.memory.saving}
          error={ratePour.error ?? memory?.error}
          onPick={e.pick}
          onQuiz={quiz.openQuiz}
        />
      );
      break;
    case 'venue':
      content = barView ? (
        <MenuView
          key={mode.venue.name ?? ''}
          venue={mode.venue}
          view={barView}
          register={register}
          e={e}
          isMember={e.isMember}
          signInEnabled={signInEnabled}
          onQuiz={quiz.openQuiz}
          place={place}
          scan={scan && !mode.venue.name}
        />
      ) : (
        <CardScreen place={place} title={e.barName ?? compass.atMenu.homeTitle}>
          <Loading />
        </CardScreen>
      );
      break;
    case 'region':
      content = (
        <RegionPanel
          regionId={mode.regionId}
          drinks={e.regionDrinks}
          register={e.register}
          name={e.name}
          initialRegion={initialRegion}
          onOpenRegion={e.openRegion}
          onChooseDrink={e.chooseDrink}
          cold={e.cold}
          side={e.side}
          onQuiz={quiz.openQuiz}
        />
      );
      break;
    case 'known':
      content = <KnownDrinks state={e.known} drafts={e.drafts} register={e.register} clear={e.clearPercent} isMember={e.isMember} />;
      break;
    case 'pours':
      content = (
        <YourPours
          onClose={e.closePours}
          back={under}
          action={e.cold ? coldPlaces({ onQuiz: quiz.openQuiz }).action : undefined}
          signInEnabled={signInEnabled}
          register={e.register}
          pours={e.pours}
          history={e.history}
          recollections={[...e.recalled.values()]}
          track={e.track}
          startLabel={e.startLabel}
          stats={e.stats}
          onRemovePour={e.removePour}
          onForget={e.forgetDrink}
          onReset={() => e.openPours('reset')}
        />
      );
      break;
    case 'reset':
      content = (
        <GuestReset
          onClose={e.closePours}
          profile={e.profile}
          pours={e.history.length}
          remembered={e.recalled.size}
          onReset={e.resetGuest}
          onQuiz={quiz.openQuiz}
        />
      );
      break;
    // One screen in three states, so the search keeps what is typed in it as a coordinate is read.
    case 'waiting':
    case 'cold':
    case 'home': {
      const cold = mode.kind === 'cold';
      content = (
        <CardScreen
          {...(cold
            ? {
                ...coldPlaces({
                  body: e.known.fromChat ? known.placeFirst(e.known.fromChat) : undefined,
                  onQuiz: quiz.openQuiz,
                }),
                back: lastBar,
              }
            : {
                title: explore.heading,
                line: home.line ?? undefined,
                place,
                action: newMenu,
              })}
        >
          {mode.kind === 'waiting' && <Loading />}
          {cold && (
            <>
              {home.line && (
                <div className="mb-4">
                  <TablePicks home={home} e={e}>
                    <p className="text-meta text-muted-foreground">{home.line}</p>
                  </TablePicks>
                </div>
              )}
              <ColdState
                onMenu={() => startMenu()}
                isMember={!!member}
                onPours={!member && e.settled.size > 0 ? showPours : undefined}
                onRate={() => {
                  e.setProfile(neutralProfile);
                  // Drinks from a chat are already waiting to be rated.
                  if (!e.known.open) e.rate.open();
                }}
              />
            </>
          )}
          {mode.kind === 'home' && (
            <HomePanel
              e={e}
              overlays={overlays}
              home={home}
              onPours={member ? undefined : showPours}
              lead={
                  <WaitingPick
                    displayName={e.name}
                    isMember={e.isMember}
                    version={e.pickVersion}
                    submitting={ratePour.submitting}
                    error={ratePour.error}
                    onQuickRate={(entry, opts) => void ratePour.submit(entry, opts)}
                    onOpenDetail={(draft, openDetail) => e.rate.open({ drink: draft.drink, draft, openDetail })}
                  />
              }
            />
          )}
        </CardScreen>
      );
      break;
    }
  }

  /** A place's title is a button, and its search and filter are beside it, so the list starts right under. */
  const atPlace = PLACES.has(mode.kind);
  if (placesOpen && atPlace) {
    content = (
      <PlacePicker
        e={e}
        title={e.venue ? (e.barName ?? compass.atMenu.homeTitle) : explore.heading}
        place={place}
        action={newMenu}
        onClose={() => {
          toggled.current = true;
          setPlacesOpen(false);
        }}
      />
    );
  }

  /** A list to find something in has the search; one drink, your pours, the questions, rating and a reveal don't. */
  const searchShown = LISTS.has(mode.kind);
  /** The filter narrows what the map draws on every screen that shows the search, so its row stays wherever the search does. */
  const showFilterBar = searchShown && (filtersOpen || overlays.drinkType !== null);

  const filterTrigger = (
    <button
      type="button"
      onClick={() => setFiltersOpen((v) => !v)}
      aria-expanded={filtersOpen}
      aria-label={overlayCopy.typeLabel}
      data-testid="map-filter-toggle"
      className={cn(
        'link-caps relative shrink-0 justify-center gap-1.5 hover:text-secondary',
        atPlace ? 'min-w-11' : 'border border-foreground bg-card px-2.5',
        filtersOpen || overlays.drinkType ? 'text-secondary' : 'text-foreground'
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="7" y1="12" x2="17" y2="12" />
        <line x1="10" y1="17" x2="14" y2="17" />
      </svg>
      {!atPlace && overlayCopy.typeButton}
      {overlays.drinkType && (
        <span aria-hidden="true" className={cn('absolute h-2 w-2 rounded-full bg-primary', atPlace ? 'right-1.5 top-2' : 'right-1 top-1')} />
      )}
    </button>
  );

  const filterBar = showFilterBar ? (
    <div role="group" aria-label={overlayCopy.typeLabel} data-testid="map-filter-bar" className="mt-2 flex flex-wrap items-center gap-1.5">
      {filtersOpen
        ? DRINK_TYPES.map((type) => {
            const active = overlays.drinkType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => overlays.setDrinkType(type)}
                aria-pressed={active}
                className={cn('chip', active && 'border-foreground bg-foreground text-card')}
                data-testid={`overlay-type-${type.toLowerCase()}`}
              >
                {overlayCopy.types[type]}
              </button>
            );
          })
        : overlays.drinkType && (
            <button
              type="button"
              onClick={() => overlays.setDrinkType(overlays.drinkType)}
              aria-label={overlayCopy.remove(overlayCopy.types[overlays.drinkType])}
              className="chip border-foreground bg-foreground text-card"
              data-testid={`overlay-type-${overlays.drinkType.toLowerCase()}`}
            >
              {overlayCopy.types[overlays.drinkType]} &times;
            </button>
          )}
    </div>
  ) : undefined;

  /** Anything about the account that needs saying, whatever is open. */
  const notices = (
    <>
      {member && e.accountIssue && (
        <div className="pt-3 text-meta">
          <p role="status">{e.accountIssue === 'signed-out' ? accountRead.signedOut : apiErrors.accountUnavailable}</p>
          <button type="button" className="mt-1 min-h-11 underline" onClick={e.retryAccountRead}>{accountRead.retry}</button>
        </div>
      )}
      {member && (e.quizSave.saving || e.quizSave.saved || e.quizSave.pending) && (
        <div className="pt-3 text-meta">
          <p role="status">
            {e.quizSave.saving ? quizCopy.saving : e.quizSave.saved ? quizCopy.saved : e.quizSave.kept ? quizCopy.queued : quizCopy.notKept}
          </p>
          {e.quizSave.pending && !e.quizSave.saving && (
            <button type="button" className="mt-1 min-h-11 underline" onClick={e.quizSave.retry}>{quizCopy.retry}</button>
          )}
        </div>
      )}
    </>
  );
  const noticed = member && (!!e.accountIssue || e.quizSave.saving || e.quizSave.saved || !!e.quizSave.pending);
  /** The questions and the reveals lay themselves out, so there the notices go first; every other screen has them under its title. */
  const placed = mode.kind !== 'quiz' && !reveal;
  const searching = searchOpen || !!e.query;
  /** An empty menu has nothing to find, and a short one is read rather than searched. */
  const canSearch = !e.venue || e.placed.length > LONG_MENU;
  const search = <SearchBox e={{ ...e, chooseDrink }} focus={searchOpen} onDone={() => setSearchOpen(false)} />;
  const tools = atPlace && !(e.venue && e.items.length === 0) && (
    <>
      {canSearch && (
        <button
          type="button"
          onClick={() => {
            setSearchOpen(!searching);
            e.setQuery('');
          }}
          aria-expanded={searching}
          aria-label={explore.search}
          data-testid="search-toggle"
          className={cn('link-caps min-w-11 shrink-0 justify-center hover:text-secondary', searching ? 'text-secondary' : 'text-foreground')}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
        </button>
      )}
      {filterTrigger}
    </>
  );
  const boxShown = searchShown && (!atPlace || (canSearch && searching));
  const found = placed && (boxShown || filterBar || noticed) && (
    <>
      {(boxShown || filterBar) && (
        <div>
          {boxShown && (
            <div className="flex items-start gap-2">
              {search}
              {!atPlace && filterTrigger}
            </div>
          )}
          {filterBar}
        </div>
      )}
      {notices}
    </>
  );

  // Over a menu the card says it.
  const saysTaste = !quiz.open && !e.venue && !e.waiting;
  return (
    <MapScreen
      bar={bar}
      barAccount={
        <div className="flex items-center">
          <People overlays={overlays} self={e.side ? publicMap.you : null} />
          {barAccount}
        </div>
      }
      label={explore.cardLabel}
      tone={reveal || quiz.point ? 'reveal' : 'card'}
      rest={quiz.open ? 'quiz' : 'standard'}
      cardRef={card}
      bodyRef={body}
      map={
        <>
          {/* The ground shows which way you lean; this says it to someone who can't see it. */}
          {saysTaste && e.leanings.length > 0 && <p className="sr-only">{taste.sentence(e.leanings)}</p>}
          <PalateMap
            ground={layers.ground}
            against={layers.against}
            points={layers.points}
            ratings={ratings}
            pins={layers.pins}
            focus={layers.focus}
            emptyBar={layers.emptyBar}
            selected={layers.selected}
            named={layers.named}
            hover={e.hover}
            onSelect={chooseDrink}
            name={e.name}
            caption={saysTaste && e.leanings.length === 0 ? <span className="label-caps">{explore.noPosition}</span> : undefined}
          />
        </>
      }
    >
      {!placed && notices}
      <CardFind.Provider value={{ tools, under: found }}>{content}</CardFind.Provider>
    </MapScreen>
  );
}

export default function Explore({
  register,
  signInEnabled,
  member,
  publicFeedDrink,
  initialQuery = '',
  initialEntry = null,
  initialDrink = null,
  initialRegion = null,
  initialVenue = null,
  initialQuiz = false,
  firstQuestion,
  tasteExpected = false,
  initialPours = null,
  bar,
  barAccount,
}: {
  register: Register;
  signInEnabled: boolean;
  /** The server's answer (`accountFor`): who is reading, before anything loads. */
  member: { did: string; handle: string | null } | null;
  publicFeedDrink?: string;
  /** `?q=` from the header's search, which works before the island does. */
  initialQuery?: string;
  /** The write-up of the drink the address opens (`?drink=`), drawn with the page rather than fetched. */
  initialEntry?: DrinkEntryData | null;
  /** The drink the address opens (`?drink=`), so the server draws its card. */
  initialDrink?: string | null;
  /** The region the address narrows the map to (`?region=`), with its write-up, so the server draws its card. */
  initialRegion?: { id: QuadrantId; entry: RegionEntryData } | null;
  /** The bar the address opens (`?venue=`), read by the server so its menu is drawn with the page. */
  initialVenue?: Venue | null;
  /** The questions are what this address opens on, so the server draws them. */
  initialQuiz?: boolean;
  /** What the questions open on (`nextStep([])`). */
  firstQuestion: QuestionStep;
  /** The reader has a coordinate somewhere (`readerHasTaste`), which only the browser can read. */
  tasteExpected?: boolean;
  /** The address opens on a guest's pours (`?pours=1`), so the server draws that screen. */
  initialPours?: PoursScreen | null;
  /** The app bar branding and account menu are passed by the page as separate slots. */
  bar?: ReactNode;
  barAccount?: ReactNode;
}) {
  useAccountOnDevice(signInEnabled, member);
  return (
    <ExploreContent
      signInEnabled={signInEnabled}
      register={register}
      member={member}
      publicFeedDrink={publicFeedDrink}
      initialQuery={initialQuery}
      initialEntry={initialEntry}
      initialDrink={initialDrink}
      initialRegion={initialRegion}
      initialVenue={initialVenue}
      initialQuiz={initialQuiz}
      firstQuestion={firstQuestion}
      tasteExpected={tasteExpected}
      initialPours={initialPours}
      bar={bar}
      barAccount={barAccount}
    />
  );
}
