import { compass, explore, known } from '@/lib/copy';
import type { MapScreenState } from '@/hooks/useMapScreen';
import { CardScreen } from './CardScreen';
import { ColdState, coldPlaces } from './ColdState';
import { HomePanel, TablePicks } from './HomePanel';
import { NewMenu } from './NewMenu';
import { Loading } from './ui';
import { WaitingPick } from './WaitingPick';

/**
 * The card with nothing open. One screen in three states, a coordinate still
 * being read, none, and home, so the search keeps what is typed in it as one
 * is read.
 */
export function HomeScreen({ screen, kind }: { screen: MapScreenState; kind: 'waiting' | 'cold' | 'home' }) {
  const { e, home, showAll, overlays, ratePour, places, showPours, startMenu } = screen;
  /** Straight from the questions, with nothing rated: the picks are here to see, and the next thing is a couple of drinks from memory. */
  const inviting = e.known.invited && e.settled.size === 0;
  /** With no coordinate, home has no places to choose from, but the bar last open is a tap away. */
  const lastBar = e.lastBar ? { name: e.lastBar.name ?? compass.atMenu.homeTitle, onOpen: e.reopenBar } : undefined;

  const parts =
    kind === 'cold'
      ? coldPlaces({ body: e.known.fromChat ? known.placeFirst(e.known.fromChat) : undefined })
      : {
          title: explore.heading,
          line: home.line ?? (inviting ? known.invite : undefined),
          place: places.place,
          action: inviting ? (
            <button type="button" onClick={e.known.accept} data-testid="rate-a-couple" className="btn btn-primary w-full">
              {known.inviteCta}
            </button>
          ) : (
            <NewMenu isMember={e.isMember} onStart={startMenu} />
          ),
        };

  return (
    <CardScreen {...parts}>
      {kind === 'waiting' && <Loading />}
      {kind === 'cold' && (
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
}
