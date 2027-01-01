import { useEffect, useRef, type ComponentProps } from 'react';
import { coldState, compass, explore, known, overlays as overlayCopy } from '@/lib/copy';
import type { MapScreenState } from '@/hooks/useMapScreen';
import { CardScreen } from './CardScreen';
import { ColdState, coldPlaces } from './ColdState';
import { GuessQuestion } from './FirstGuess';
import { HomePanel, TablePicks } from './HomePanel';
import { NewMenu } from './NewMenu';
import { Loading } from './ui';
import { WaitingPick } from './WaitingPick';

/**
 * The card with nothing open. One screen in three states, a coordinate still
 * being read, none (and the two questions, with someone on the map), and home, so the search keeps what is typed in it as one
 * is read.
 */
export function HomeScreen({ screen, kind }: { screen: MapScreenState; kind: 'waiting' | 'cold' | 'home' }) {
  const { e, home, showAll, overlays, ratePour, places, showPours, startMenu, asking } = screen;
  /** Straight from the questions, with nothing rated: the picks are here to see, and the next thing is a couple of drinks from memory. */
  const inviting = e.known.invited && e.settled.size === 0;
  /** With no coordinate, home has no places to choose from, but the bar last open is a tap away. */
  const lastBar = e.lastBar ? { name: e.lastBar.name ?? compass.atMenu.homeTitle, onOpen: e.reopenBar } : undefined;

  // The plates that were answered are gone: go on from the title of the list they ranked.
  const title = useRef<HTMLHeadingElement>(null);
  const wasAsking = useRef(asking);
  useEffect(() => {
    if (wasAsking.current && !asking) title.current?.focus({ preventScroll: true });
    wasAsking.current = asking;
  }, [asking]);

  const { pick } = home;
  const company = overlays.people.length;
  /** Their list is on its way, and its button with it: one that changed as it came would lose the tap. */
  const joining = kind === 'waiting' && company > 0;
  const main = pick ? (
    <button type="button" onClick={() => e.pick(pick)} className="btn btn-primary w-full">
      <span className="truncate">{compass.atMenu.pick(e.name(pick))}</span>
    </button>
  ) : inviting ? (
    <button type="button" onClick={e.known.accept} data-testid="rate-a-couple" className="btn btn-primary w-full">
      {known.inviteCta}
    </button>
  ) : (
    <NewMenu isMember={e.isMember} onStart={startMenu} />
  );

  const parts = (): ComponentProps<typeof CardScreen> => {
    if (asking) return { title: coldState.title };
    if (kind !== 'cold') return { title: explore.heading, line: home.line ?? (inviting ? known.invite : undefined), place: places.place, action: joining ? undefined : main };
    if (e.known.fromChat) return coldPlaces({ body: known.placeFirst(e.known.fromChat) });
    if (company === 0) return coldPlaces();
    // With someone on the map, the two questions are enough to rank their list for both.
    return {
      title: coldState.title,
      line: overlayCopy.guessOffer,
      action: (
        <button type="button" onClick={e.guess.start} className="btn btn-primary w-full">
          {overlayCopy.findOne(company)}
        </button>
      ),
    };
  };

  return (
    <CardScreen {...parts()} titleRef={title}>
      {asking && <GuessQuestion guess={e.guess} />}
      {kind === 'waiting' && <Loading />}
      {kind === 'cold' && !asking && (
        <>
          {home.line && (
            <div className="mb-4">
              <TablePicks home={home} e={e}>
                <p className="text-meta text-muted-foreground">{home.line}</p>
              </TablePicks>
            </div>
          )}
          <ColdState
            lastBar={lastBar}
            onMenu={() => startMenu()}
            isMember={e.isMember}
            onPours={!e.isMember && e.settled.size > 0 ? showPours : undefined}
            onRate={() => {
              // Drinks from a chat are already waiting to be rated.
              if (e.known.open) e.rateFromCentre();
              else e.rate.open();
            }}
          />
        </>
      )}
      {kind === 'home' && (
        <HomePanel
          e={e}
          overlays={overlays}
          home={home}
          onMoreDrinks={showAll}
          onMoreBars={() => places.setOpen(true)}
          onPours={e.isMember ? undefined : showPours}
          menu={pick && <NewMenu quiet isMember={e.isMember} onStart={startMenu} />}
          lead={
            <WaitingPick
              displayName={e.name}
              isMember={e.isMember}
              version={e.pickVersion}
              onDrop={e.dropPick}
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
}
