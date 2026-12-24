import type { ReactNode } from 'react';
import { compass, explore, places as copy } from '@/lib/copy';
import type { Explore } from '@/hooks/useExplore';
import { CardScreen, type Place } from './CardScreen';
import { DrinkRow } from './DrinkRow';
import { NearList } from './Near';
import { SectionTitle } from './ui';

/**
 * The list of places, open under the card's title: anywhere, the bar you were
 * last at, your bars and bars near you. Each says whether it has a menu before
 * it is chosen, and the button starts a new one.
 */
export function PlacePicker({
  e,
  title,
  place,
  action,
  onClose,
}: {
  e: Pick<Explore, 'venue' | 'barName' | 'items' | 'lastBar' | 'barHits' | 'nearby' | 'openBar' | 'leaveBar' | 'reopenBar'>;
  title: string;
  place: Place;
  action: ReactNode;
  onClose: () => void;
}) {
  const { venue, lastBar } = e;
  const current = venue
    ? { name: e.barName, drinks: e.items.length, published: !!venue.published }
    : lastBar && { name: lastBar.name, drinks: lastBar.drinks, published: !!lastBar.published };
  const yours = e.barHits.filter((b) => b.name.toLowerCase() !== current?.name?.toLowerCase());
  const listed = [current?.name ?? '', ...yours.map((b) => b.name)];
  const go = (to: () => void) => () => {
    to();
    onClose();
  };

  return (
    <CardScreen title={title} place={place} action={action}>
      <div data-testid="place-picker">
        <ol>
          <DrinkRow title={explore.heading} note={copy.anywhereNote} selected={!venue} onSelect={go(() => venue && e.leaveBar())} />
          {current && (
            <DrinkRow
              title={current.name ?? compass.atMenu.homeTitle}
              note={current.drinks > 0 ? copy.menu(current.drinks, current.published) : copy.noMenu}
              selected={!!venue}
              onSelect={go(() => !venue && e.reopenBar())}
            />
          )}
        </ol>
        {yours.length > 0 && (
          <section className="card-section">
            <SectionTitle>{compass.yourBars}</SectionTitle>
            <ol>
              {yours.map((b) => (
                <DrinkRow key={b.name} title={b.name} note={copy.noMenu} figure={compass.barPours(b.pours)} onSelect={go(() => e.openBar({ name: b.name }))} />
              ))}
            </ol>
          </section>
        )}
        <NearList nearby={e.nearby} listed={listed} onOpen={(b) => go(() => e.openBar({ name: b.name, at: { lat: b.lat, lon: b.lon }, osmId: b.id }))()} />
      </div>
    </CardScreen>
  );
}
