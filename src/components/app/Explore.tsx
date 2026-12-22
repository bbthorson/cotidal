import { useMemo, useRef, useState, type ReactNode } from 'react';
import { accountRead, apiErrors, compass, compare as compareCopy, explore, known, overlays as overlayCopy, reveal as quizCopy, taste } from '@/lib/copy';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { Register } from '@/lib/drinks/register';
import { neutralProfile } from '@/lib/palate/guest-palate';
import type { DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { RegionEntryData } from '@/lib/map/region-entry';
import { DRINK_TYPES } from '@/lib/views/home-view';
import { resolveCardMode, resolveMapLayers } from '@/lib/views/map-screen-view';
import { rememberedLine } from '@/lib/views/moved-view';
import { cn } from '@/lib/utils';
import { useExplore } from '@/hooks/useExplore';
import { useHomeLists } from '@/hooks/useHomeLists';
import { useOverlays } from '@/hooks/useOverlays';
import { useQuizOverlay } from '@/hooks/useQuizOverlay';
import { useRatePour } from '@/hooks/useRatePour';
import { useCardScroll } from '@/hooks/useCardScroll';
import { AtprotoProvider, useAtprotoContext } from './AtprotoProvider';
import { ColdState } from './ColdState';
import { DrinkPanel } from './DrinkPanel';
import { HomePanel } from './HomePanel';
import { KnownDrinks } from './KnownDrinks';
import { MapScreen } from './MapScreen';
import { MenuView } from './MenuView';
import { OverlayBar } from './OverlayBar';
import { PalateMap } from './PalateMap';
import { QuizCard } from './QuizCard';
import { RatePanel } from './RatePanel';
import { RegionPanel } from './RegionPanel';
import { SearchBox } from './SearchBox';
import { WaitingPick } from './WaitingPick';
import { entryFromDraft } from '@/lib/pours/pick-age';
import { hedonicsOf } from '@/lib/palate/ratings';
import { YourPours } from './YourPours';

/**
 * The app, on one screen: your map fixed in place as the background, the
 * search and overlay strip at the top of the card, and one card for everything
 * else. State lives in hooks (`useExplore`, `useOverlays`, `useQuizOverlay`,
 * `useRatePour`, `useCardScroll`); screen and map-layer resolution live in
 * `src/lib/views/map-screen-view.ts`.
 */
function ExploreContent({
  register,
  member,
  publicFeedDrink,
  initialQuery,
  initialEntry,
  initialDrink,
  initialRegion,
  bar,
  barAccount,
}: {
  register: Register;
  member: { did: string; handle: string | null } | null;
  publicFeedDrink?: string;
  initialQuery: string;
  initialEntry: DrinkEntryData | null;
  initialDrink: string | null;
  initialRegion: { id: QuadrantId; entry: RegionEntryData } | null;
  bar?: ReactNode;
  barAccount?: ReactNode;
}) {
  const e = useExplore(register, member, initialQuery, initialEntry?.name ?? initialDrink, initialRegion?.id ?? null);
  const { isEnabled, openSignIn } = useAtprotoContext();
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

  const quiz = useQuizOverlay(e.profile, e.forgetProfile);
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

  const home = useHomeLists(e, overlays);

  const mode = resolveCardMode({
    quizOpen: quiz.open,
    rateRequest: e.rate.request,
    hasLastPour: !!ratePour.lastPour,
    moved: reveal,
    selectedDrink: e.selectedDrink,
    venue: e.venue,
    region: e.region,
    knownOpen: e.known.open,
    poursOpen: e.poursOpen,
    cold: e.cold,
  });

  const layers = resolveMapLayers({
    quizOpen: quiz.open,
    quizGround: quiz.ground,
    quizShoal: quiz.shoal,
    quizPoint: quiz.point,
    moved,
    ground: e.ground,
    fog: e.fog,
    askedNames: mode.kind === 'known' ? (e.known.asked ?? []) : null,
    againstGround: overlays.againstGround,
    companionPoints: overlays.companionPoints,
    venueOpen: !quiz.open && !!e.venue,
    rankedDrinks: e.ranked.map((r) => r.drink),
    searchFocus: e.searchFocus,
    searchShown: e.searchShown,
    overlayFocus: overlays.focusDrinks,
    comparedNames: overlays.comparedNames,
    region: e.region,
    regionFocus: e.regionFocus,
    regionShown: e.regionShown,
    selected: e.selected,
    cold: e.cold,
    homeMenuNames: home.menu.map((d) => d.name),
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

  // While it asks which drinks you know, a drink tapped on the map or found in the search is one more to rate.
  // One you have poured has a better rating than memory, so it opens as ever.
  const chooseDrink =
    mode.kind === 'known'
      ? (drinkName: string) => {
          if (e.lastPour.has(drinkName)) return e.chooseDrink(drinkName);
          e.setQuery('');
          e.known.add(drinkName);
        }
      : e.chooseDrink;

  const startMenu = () => e.openBar({ name: null });

  // How the open drink's rating from memory went, when that was the last thing tapped.
  const memory = e.selectedDrink && e.memory.last?.ratings.some((r) => r.drinkName === e.selectedDrink?.name) ? e.memory.last : null;

  let content: ReactNode;
  switch (mode.kind) {
    case 'quiz':
      content = (
        <QuizCard
          onShoal={quiz.setShoal}
          onPoint={quiz.setPoint}
          onAnswered={quiz.markAnswered}
          saveAccountQuiz={member ? e.quizSave.submit : undefined}
          saving={e.quizSave.saving}
          resumeMenu={!!e.venue}
          onDone={(finished, pickFromMenu) => {
            if (!member) e.setProfile(finished);
            if (pickFromMenu && !e.venue) startMenu();
            quiz.closeQuiz();
            // On to clearing some fog, unless they came for a drink, a region or a menu: then that is next.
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
          onClose={closeRate}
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
          sameSpot={e.sameSpot}
          venue={e.venue}
          atBar={!!e.venue && e.ranked.some((r) => r.drink.name === mode.drink.name)}
          regionOpen={e.region}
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
      content = (
        <MenuView
          key={mode.venue.name ?? ''}
          venue={mode.venue}
          register={register}
          profile={e.profile}
          isMember={e.isMember}
          signInEnabled={isEnabled}
          onSignIn={openSignIn}
          items={e.items}
          setItems={e.setItems}
          typedBar={e.typedBar}
          setTypedBar={e.setTypedBar}
          ranked={e.ranked}
          reading={e.reading}
          pinned={e.selected}
          onUnpin={e.closeDrink}
          barFeedback={e.barFeedback}
          ratings={scores}
          drinkType={overlays.drinkType}
          reasonFor={e.reasonFor}
          tableMembers={overlays.tableMembers}
          overlays={overlays}
          onQuiz={quiz.openQuiz}
          onBack={() => {
            e.leaveBar();
            e.setQuery('');
          }}
          onPick={e.pick}
        />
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
        />
      );
      break;
    case 'known':
      content = <KnownDrinks state={e.known} drafts={e.drafts} register={e.register} clear={e.clearPercent} isMember={e.isMember} />;
      break;
    case 'pours':
      content = (
        <div className="pb-6 pt-2">
          <button
            type="button"
            onClick={e.closePours}
            className="link-caps mb-2 flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            &larr; {explore.backToStart}
          </button>
          <YourPours
            member={member}
            isMember={e.isMember}
            signInEnabled={isEnabled}
            onSignIn={openSignIn}
            register={e.register}
            pours={e.pours}
            history={e.history}
            recollections={[...e.recalled.values()]}
            track={e.track}
            startLabel={e.startLabel}
            stats={e.stats}
          />
        </div>
      );
      break;
    case 'cold':
      content = (
        <ColdState
          body={e.known.fromChat ? known.placeFirst(e.known.fromChat) : undefined}
          onQuiz={quiz.openQuiz}
          onMenu={startMenu}
          onSignIn={openSignIn}
          onGuest={() => {
            e.setProfile(neutralProfile);
            // Drinks from a chat are already waiting to be rated.
            if (!e.known.open) e.rate.open();
          }}
        />
      );
      break;
    case 'home':
      content = <HomePanel e={e} overlays={overlays} home={home} member={member} />;
      break;
  }

  const [filtersOpen, setFiltersOpen] = useState(false);
  /** The search, and the filter beside it, sit at the top of the card, except during the questions, rating or a reveal. */
  const searchShown = mode.kind !== 'quiz' && mode.kind !== 'rate' && !reveal;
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
        'relative flex h-11 w-11 shrink-0 items-center justify-center border border-foreground bg-card transition-colors hover:text-secondary',
        filtersOpen || overlays.drinkType ? 'text-secondary' : 'text-foreground'
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="7" y1="12" x2="17" y2="12" />
        <line x1="10" y1="17" x2="14" y2="17" />
      </svg>
      {overlays.drinkType && (
        <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />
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

  return (
    <MapScreen
      bar={bar}
      barAccount={barAccount}
      label={explore.cardLabel}
      tone={reveal || quiz.point ? 'reveal' : 'card'}
      rest={quiz.open ? 'quiz' : mode.kind === 'venue' ? 'menu' : 'standard'}
      cardRef={card}
      bodyRef={body}
      map={
        <PalateMap
          ground={layers.ground}
          fog={layers.fog}
          against={layers.against}
          shoal={layers.shoal}
          points={layers.points}
          ratings={ratings}
          pins={layers.pins}
          focus={layers.focus}
          emptyBar={layers.emptyBar}
          selected={layers.selected}
          region={e.region}
          regionNamesOnPhone={quiz.open || !!e.region}
          named={layers.named}
          hover={e.hover}
          onSelect={chooseDrink}
          name={e.name}
          caption={
            quiz.open ? undefined : e.leanings.length > 0 ? (
              <>
                <span className="label-caps">{taste.label} </span>
                <span className="font-serif text-ui italic text-primary">{taste.phrases(e.leanings)}</span>
              </>
            ) : (
              <span className="label-caps">{explore.noPosition}</span>
            )
          }
        />
      }
    >
      {searchShown && (
        <div className="pt-3">
          <div className="flex items-start gap-2">
            <SearchBox e={{ ...e, chooseDrink }} />
            {filterTrigger}
          </div>
          {filterBar}
          {/* The screen's one action comes under the search, so the card's head is the same on every screen. */}
          {mode.kind === 'home' && (
            <button type="button" onClick={startMenu} className="btn btn-primary mt-3 w-full">
              {compass.atMenu.homeTitle}
            </button>
          )}
          {mode.kind === 'home' && (
            <>
              <WaitingPick
                displayName={e.name}
                isMember={e.isMember}
                version={e.pickVersion}
                submitting={ratePour.submitting}
                error={ratePour.error}
                onQuickRate={(entry, opts) => void ratePour.submit(entry, opts)}
                onOpenDetail={(draft, openDetail) => e.rate.open({ drink: draft.drink, draft, openDetail })}
              />
            </>
          )}
          {(mode.kind === 'home' || mode.kind === 'venue') && <OverlayBar overlays={overlays} e={e} />}
        </div>
      )}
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
      {content}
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
  /** The app bar branding and account menu are passed by the page as separate slots. */
  bar?: ReactNode;
  barAccount?: ReactNode;
}) {
  return (
    <AtprotoProvider enabled={signInEnabled} member={member}>
      <ExploreContent
        register={register}
        member={member}
        publicFeedDrink={publicFeedDrink}
        initialQuery={initialQuery}
        initialEntry={initialEntry}
        initialDrink={initialDrink}
        initialRegion={initialRegion}
        bar={bar}
        barAccount={barAccount}
      />
    </AtprotoProvider>
  );
}
