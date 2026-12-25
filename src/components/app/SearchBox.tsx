import { useEffect, useRef } from 'react';
import { compass, explore } from '@/lib/copy';
import { mapHref } from '@/lib/site-nav';
import { menuMatching } from '@/lib/views/bar-view';
import { foundAs, matchDrink } from '@/lib/drinks/search';
import { brandOf } from '@/lib/drinks/producers';
import { formatDistance } from '@/lib/drinks/osm';
import type { Explore } from '@/hooks/useExplore';
import { useTypedEarly } from '@/hooks/useTypedEarly';
import { cn } from '@/lib/utils';
import { AskedLine, AskRow } from './AskRow';

/** The search's id, which the server-rendered page is checked for. */
const SEARCH_ID = 'map-search';

/**
 * The one search, under the card's title: drinks by name or what
 * is in them, bars by name (yours, near you, or any name typed, which opens as
 * a bar with no known menu), and a drink not on the map, which can still be
 * rated. Words that say what a drink is like are asked about (`AskRow`). With a bar open its name sits in the box, and the box searches its
 * menu.
 *
 * It is content, not navigation, so it lives in the card rather than the app
 * bar. Rendered on the server as a plain GET form to `/?q=`, so it works
 * before the island does and with script off; once the island is up, a
 * submit opens the first result in place, and what was typed before then is kept.
 */
type SearchBoxProps = {
  e: Pick<
    Explore,
    | 'query'
    | 'setQuery'
    | 'searching'
    | 'drinkHits'
    | 'barHits'
    | 'nearHits'
    | 'offerBar'
    | 'name'
    | 'reasonFor'
    | 'chooseDrink'
    | 'venue'
    | 'placed'
    | 'openBar'
    | 'rate'
    | 'ask'
    | 'asking'
    | 'asked'
    | 'menuAsked'
    | 'isMember'
  >;
  signInEnabled: boolean;
  /** It was just asked for: ready to type in. */
  focus?: boolean;
  /** A result was chosen, or Escape pressed. */
  onDone?: () => void;
  /** Whether the results show, kept by the caller: the box goes while a drink is open, and comes back as it was. */
  open: boolean;
  setOpen: (open: boolean) => void;
};

export function SearchBox({ e, signInEnabled, focus = false, onDone, open, setOpen }: SearchBoxProps) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useTypedEarly(`#${SEARCH_ID} input`, e.query, (typed) => {
    e.setQuery(typed);
    if (document.activeElement === input.current) setOpen(true);
  });

  useEffect(() => {
    const away = (ev: PointerEvent) => {
      if (root.current && !root.current.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [setOpen]);

  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);

  const done = () => {
    onDone?.();
    setOpen(false);
    input.current?.blur();
  };
  /** A drink opens over the results, which are left out to come back to. */
  const choose = (drinkName: string, brand: string | null = null) => {
    onDone?.();
    input.current?.blur();
    e.chooseDrink(drinkName, brand);
  };
  const inMenu = !!e.venue;
  const menuHits = !inMenu || !e.searching ? [] : (e.menuAsked ?? menuMatching(e.query, e.placed, e.drinkHits));
  const showResults = open && e.searching;
  const hits = inMenu ? menuHits.length : e.drinkHits.length + e.barHits.length + e.nearHits.length;
  /** Words read as asking for something: they name no bar, and no drink to rate. */
  const understood = !!e.asked?.ask;
  // A drink's whole name asks for nothing more.
  const askRow = matchDrink(e.query) ? null : <AskRow e={e} first={hits === 0} signInEnabled={signInEnabled} />;
  // A brand's name first, when that is what found the drink.
  const noteFor = (d: Explore['drinkHits'][number]) => [foundAs(e.query, d, e.name(d.name)), e.reasonFor(d)].filter(Boolean).join(' · ');

  return (
    <div ref={root} id={SEARCH_ID} className="relative min-w-0 flex-1">
      <form
        role="search"
        action={mapHref}
        method="get"
        onSubmit={(ev) => {
          ev.preventDefault();
          const first = root.current?.querySelector<HTMLButtonElement>('[data-result]');
          first?.click();
        }}
        className="flex min-h-11 items-center gap-1 border border-foreground bg-card pl-2 focus-within:ring-2 focus-within:ring-ring"
      >
        <label className="flex min-w-0 flex-1">
          <span className="sr-only">{compass.searchLabel}</span>
          <input
            ref={input}
            type="search"
            name="q"
            value={e.query}
            onChange={(ev) => {
              e.setQuery(ev.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape') done();
            }}
            placeholder={inMenu ? explore.searchThisMenu : compass.placeholder}
            autoComplete="off"
            className="search-plain min-h-10.5 w-full min-w-0 border-0 bg-transparent px-1 text-field text-foreground outline-hidden placeholder:text-muted-foreground"
          />
        </label>
        {e.query && (
          <button
            type="button"
            aria-label={explore.clear}
            onClick={() => {
              e.setQuery('');
              input.current?.focus();
            }}
            className="relative flex h-10 w-11 shrink-0 after:absolute after:inset-x-0 after:-inset-y-0.5 items-center justify-center font-condensed text-title leading-none text-muted-foreground hover:text-foreground"
          >
            &times;
          </button>
        )}
      </form>

      {showResults && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-sheet overflow-y-auto border border-foreground bg-card shadow-mcm">
          <AskedLine e={e} found={(inMenu ? menuHits : e.drinkHits).length > 0} />
          {hits === 0 && askRow}
          {inMenu ? (
            menuHits.length > 0 ? (
              <Group title={compass.drinksTitle}>
                {menuHits.map((r) => (
                  <Result key={r.drink.name} title={r.item.brand ?? e.name(r.drink.name)} note={e.reasonFor(r.drink)} onPick={() => choose(r.drink.name)} />
                ))}
              </Group>
            ) : (
              !understood && <p className="px-3.5 py-3 text-meta text-muted-foreground">{explore.nothing}</p>
            )
          ) : (
            <>
              {e.drinkHits.length > 0 && (
                <Group title={compass.drinksTitle}>
                  {e.drinkHits.map((d) => (
                    <Result key={d.name} title={e.name(d.name)} note={noteFor(d)} onPick={() => choose(d.name, brandOf(foundAs(e.query, d, e.name(d.name)), d))} />
                  ))}
                </Group>
              )}
              {!understood && (e.barHits.length > 0 || e.nearHits.length > 0 || e.offerBar) && (
                <Group title={compass.barsTitle}>
                  {e.barHits.map((b) => (
                    <Result key={b.name} title={b.name} note={compass.barPours(b.pours)} onPick={() => { e.openBar({ name: b.name }); done(); }} />
                  ))}
                  {e.nearHits.map((b) => (
                    <Result
                      key={b.id}
                      title={b.name}
                      note={`${compass.kinds[b.kind]} · ${formatDistance(b.distance)}`}
                      onPick={() => { e.openBar({ name: b.name, at: { lat: b.lat, lon: b.lon } }); done(); }}
                    />
                  ))}
                  {e.offerBar && (
                    <Result title={compass.pickAt(e.offerBar)} onPick={() => { e.openBar({ name: e.offerBar }); done(); }} caps />
                  )}
                </Group>
              )}
              {!understood && e.drinkHits.length === 0 && (
                <div className="border-t border-border px-3.5 py-3">
                  <p className="text-meta text-muted-foreground">{compass.noDrinks}</p>
                  <button
                    type="button"
                    onClick={() => {
                      e.rate.open({ drink: e.query.trim() });
                      done();
                    }}
                    className="link-go mt-1 flex"
                  >
                    {compass.rateUnlisted(e.query.trim())} &rarr;
                  </button>
                </div>
              )}
            </>
          )}
          {hits > 0 && askRow}
        </div>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="label-caps px-3.5 pb-1 pt-3">{title}</h2>
      <ul>{children}</ul>
    </section>
  );
}

function Result({ title, note, onPick, caps }: { title: string; note?: string | null; onPick: () => void; caps?: boolean }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        data-result
        onClick={onPick}
        className="flex min-h-11 w-full flex-col items-start px-3.5 py-2 text-left hover:bg-background focus-ring-inset"
      >
        <span className={cn(caps ? 'link-go' : 'font-serif text-prose font-bold text-foreground')}>{title}</span>
        {note && <span className="text-meta text-muted-foreground">{note}</span>}
      </button>
    </li>
  );
}
