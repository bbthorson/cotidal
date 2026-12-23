import { useState } from 'react';
import { compass, overlays as copy } from '@/lib/copy';
import type { Explore } from '@/hooks/useExplore';
import { cn } from '@/lib/utils';
import { DrinkRow } from './DrinkRow';
import { NearList } from './Near';
import { SectionTitle } from './ui';

/**
 * `At a bar`, on where to next: narrows the drinks to one bar's menu, from a
 * list that opens in place (your bars, bars near you, or a menu in hand).
 * With a bar open, the card's title says which.
 */
export function BarPicker({ e }: { e: Pick<Explore, 'barHits' | 'nearby' | 'openBar'> }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn('chip self-start', open && 'border-foreground text-foreground')}
        data-testid="overlay-where-btn"
      >
        {copy.whereButton}
      </button>

      {open && (
        <div className="border-y border-border py-3" data-testid="where-picker">
          <div className="card-stack">
            {e.barHits.length > 0 && (
              <section className="card-section">
                <SectionTitle>{compass.yourBars}</SectionTitle>
                <ol>
                  {e.barHits.map((b) => (
                    <DrinkRow
                      key={b.name}
                      title={b.name}
                      figure={compass.barPours(b.pours)}
                      onSelect={() => {
                        e.openBar({ name: b.name });
                        setOpen(false);
                      }}
                    />
                  ))}
                </ol>
              </section>
            )}

            <NearList
              nearby={e.nearby}
              onOpen={(b) => {
                e.openBar({ name: b.name, at: { lat: b.lat, lon: b.lon }, osmId: b.id });
                setOpen(false);
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              e.openBar({ name: null });
              setOpen(false);
            }}
            className="link-go mt-3 flex"
          >
            {compass.haveMenu} &rarr;
          </button>
        </div>
      )}
    </div>
  );
}
