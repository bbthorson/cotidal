import { useState, type ReactNode } from 'react';
import { explore, overlays as copy } from '@/lib/copy';
import { DRINK_TYPES } from '@/lib/views/home-view';
import { resolveFind } from '@/lib/views/map-screen-view';
import { cn } from '@/lib/utils';
import type { MapScreenState } from '@/hooks/useMapScreen';
import type { OverlaysState } from '@/hooks/useOverlays';
import { CardFind } from './CardScreen';
import { SearchBox } from './SearchBox';

const ICON = { viewBox: '0 0 24 24', className: 'h-5 w-5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/**
 * The search and the drink-type filter, handed to whichever screen the card
 * holds (`CardFind`), which gives them their places. Which of them show is
 * `resolveFind`'s to say. They stay out as one list gives way to another.
 */
export function MapFind({ screen, signInEnabled, notices, children }: { screen: MapScreenState; signInEnabled: boolean; /** Anything about the account that needs saying, under the title. */ notices: ReactNode; children: ReactNode }) {
  const { e, overlays, mode, chooseDrink } = screen;
  const [typesOpen, setTypesOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const find = resolveFind({
    kind: mode.kind,
    menu: e.venue ? { lines: e.items.length, placed: e.placed.length } : null,
    searchOpen,
    query: e.query,
    typesOpen,
    typed: overlays.drinkType !== null,
  });

  const typesButton = (
    <TypesButton
      open={typesOpen}
      active={overlays.drinkType !== null}
      icon={find.atPlace}
      onToggle={() => {
        // A search and a type each say what the map draws: opening the types puts the search away, words and all.
        if (!typesOpen) e.setQuery('');
        setTypesOpen(!typesOpen);
      }}
    />
  );
  const tools = find.tools && (
    <>
      {find.searchTool && (
        <button
          type="button"
          onClick={() => {
            setSearchOpen(!find.searching);
            e.setQuery('');
          }}
          aria-expanded={find.searching}
          aria-label={explore.search}
          data-testid="search-toggle"
          className={cn('link-caps min-w-11 shrink-0 justify-center hover:text-secondary', find.searching ? 'text-secondary' : 'text-foreground')}
        >
          <svg aria-hidden="true" {...ICON}>
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
        </button>
      )}
      {typesButton}
    </>
  );
  const under = (find.box || find.types || notices) && (
    <>
      {(find.box || find.types) && (
        <div>
          {find.box && (
            <div className="flex items-start gap-2">
              <SearchBox e={{ ...e, chooseDrink }} signInEnabled={signInEnabled} focus={searchOpen} onDone={() => setSearchOpen(false)} open={resultsOpen} setOpen={setResultsOpen} />
              {!find.atPlace && typesButton}
            </div>
          )}
          {find.types && <TypesRow open={typesOpen} overlays={overlays} />}
        </div>
      )}
      {notices}
    </>
  );
  return <CardFind.Provider value={{ tools, under }}>{children}</CardFind.Provider>;
}

/** Opens the drink types: an icon beside a place's title, a labelled button beside the search box. */
function TypesButton({ open, active, icon, onToggle }: { open: boolean; active: boolean; icon: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={copy.typeLabel}
      data-testid="map-filter-toggle"
      className={cn(
        'link-caps relative shrink-0 justify-center gap-1.5 hover:text-secondary',
        icon ? 'min-w-11' : 'border border-foreground bg-card px-2.5',
        open || active ? 'text-secondary' : 'text-foreground'
      )}
    >
      <svg aria-hidden="true" {...ICON}>
        <line x1="4" y1="7" x2="20" y2="7" />
        <line x1="7" y1="12" x2="17" y2="12" />
        <line x1="10" y1="17" x2="14" y2="17" />
      </svg>
      {!icon && copy.typeButton}
      {active && <span aria-hidden="true" className={cn('absolute h-2 w-2 rounded-full bg-primary', icon ? 'right-1.5 top-2' : 'right-1 top-1')} />}
    </button>
  );
}

/** Every drink type to choose from, or, shut, the one chosen and a way to drop it. */
function TypesRow({ open, overlays: { drinkType, setDrinkType } }: { open: boolean; overlays: Pick<OverlaysState, 'drinkType' | 'setDrinkType'> }) {
  return (
    <div role="group" aria-label={copy.typeLabel} data-testid="map-filter-bar" className="mt-2 flex flex-wrap items-center gap-1.5">
      {open
        ? DRINK_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setDrinkType(type)}
              aria-pressed={drinkType === type}
              className={cn('chip', drinkType === type && 'border-foreground bg-foreground text-card')}
              data-testid={`overlay-type-${type.toLowerCase()}`}
            >
              {copy.types[type]}
            </button>
          ))
        : drinkType && (
            <button
              type="button"
              onClick={() => setDrinkType(drinkType)}
              aria-label={copy.remove(copy.types[drinkType])}
              className="chip border-foreground bg-foreground text-card"
              data-testid={`overlay-type-${drinkType.toLowerCase()}`}
            >
              {copy.types[drinkType]} &times;
            </button>
          )}
    </div>
  );
}
