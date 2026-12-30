import { compass, explore } from '@/lib/copy';
import type { DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { RegionEntryData } from '@/lib/map/region-entry';
import { ratedDrinkName } from '@/lib/palate/ratings';
import { poursHref } from '@/lib/site-nav';
import { rememberedLine } from '@/lib/views/moved-view';
import type { MapScreenState } from '@/hooks/useMapScreen';
import { CardScreen } from './CardScreen';
import { coldPlaces } from './ColdState';
import { DrinkPanel } from './DrinkPanel';
import { GuestReset } from './GuestReset';
import { HomeScreen } from './HomeScreen';
import { KnownDrinks } from './KnownDrinks';
import { MenuView } from './MenuView';
import { NewMenu } from './NewMenu';
import { PlacePicker } from './PlacePicker';
import { RatePanel } from './RatePanel';
import { RegionPanel } from './RegionPanel';
import { Loading } from './ui';
import { YourPours } from './YourPours';

/**
 * What the card holds on `/`: the one screen `resolveCardMode` says, given
 * what it draws, or the list of places over it. Each screen is a component of
 * its own; nothing is decided here.
 */
export function ExploreCard({
  screen,
  member,
  signInEnabled,
  publicFeedDrink,
  initialEntry,
  initialRegion,
}: {
  screen: MapScreenState;
  member: { did: string; handle: string | null } | null;
  signInEnabled: boolean;
  publicFeedDrink?: string;
  initialEntry: DrinkEntryData | null;
  initialRegion: { id: QuadrantId; entry: RegionEntryData } | null;
}) {
  const { e, mode, barView, ratePour, places, back } = screen;
  const { place } = places;
  const barTitle = e.barName ?? compass.atMenu.homeTitle;

  if (screen.placesOpen) {
    return (
      <PlacePicker
        e={e}
        title={e.venue ? barTitle : explore.heading}
        place={place}
        action={<NewMenu isMember={e.isMember} onStart={screen.startMenu} />}
        onClose={places.close}
      />
    );
  }

  switch (mode.kind) {
    case 'rate':
      return (
        <RatePanel
          request={mode.request}
          publicFeedDrink={publicFeedDrink}
          ratePour={ratePour}
          back={back}
          onClose={screen.closeRate}
          poursHref={poursHref(member ? { kind: 'member', ...member } : { kind: 'guest' })}
          onPours={member ? undefined : screen.showPours}
          register={e.register}
          isMember={e.isMember}
        />
      );
    case 'drink': {
      const { drink } = mode;
      // How its rating from memory went, when that was the last thing tapped.
      const memory = e.memory.last?.ratings.some((r) => ratedDrinkName({ drink: { name: r.drinkName } }) === drink.name) ? e.memory.last : null;
      return (
        <DrinkPanel
          drink={drink}
          brand={e.brand}
          initialEntry={initialEntry}
          register={e.register}
          name={e.name}
          cold={e.cold}
          side={e.side}
          reason={e.reasonFor(drink)}
          lastPour={e.lastPour.get(drink.name)}
          recalled={e.recalled.get(drink.name)}
          venue={e.venue}
          back={back}
          onClose={e.closeDrink}
          onChooseDrink={e.chooseDrink}
          onRate={e.rateDrink}
          onQuickRate={screen.quickRate}
          onRemember={screen.rememberDrink}
          remembered={memory && !memory.error ? rememberedLine(e.memory.effect, drink.name, memory.ratings[0].hedonic, e.name) : null}
          ratingPlace={e.rateDraftFor(drink.name).bar ?? null}
          isMember={e.isMember}
          submitting={ratePour.submitting || e.memory.saving}
          error={ratePour.error ?? memory?.error}
          onPick={e.pick}
        />
      );
    }
    case 'venue':
      return barView ? (
        <MenuView
          key={mode.venue.name ?? ''}
          venue={mode.venue}
          view={barView}
          register={e.register}
          e={e}
          isMember={e.isMember}
          signInEnabled={signInEnabled}
          place={place}
          asking={screen.asking}
          scan={screen.scan && !mode.venue.name}
        />
      ) : (
        <CardScreen place={place} title={barTitle}>
          <Loading />
        </CardScreen>
      );
    case 'region':
      return (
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
        />
      );
    case 'known':
      return <KnownDrinks state={e.known} drafts={e.drafts} register={e.register} clear={e.clearPercent} isMember={e.isMember} />;
    case 'pours':
      return (
        <YourPours
          onClose={e.closePours}
          back={screen.underPours}
          action={e.cold ? coldPlaces().action : undefined}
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
    case 'reset':
      return (
        <GuestReset
          onClose={e.closePours}
          profile={e.profile}
          pours={e.history.length}
          remembered={e.recalled.size}
          onReset={e.resetGuest}
        />
      );
    case 'waiting':
    case 'cold':
    case 'home':
      return <HomeScreen screen={screen} kind={mode.kind} />;
  }
}
