import { useEffect, useRef, useState } from 'react';
import { chart, compass, explore, menu, venuePage } from '@/lib/copy';
import { sameLine } from '@/lib/drinks/house-drink';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import type { BarView, MenuRow } from '@/lib/views/bar-view';
import type { Explore } from '@/hooks/useExplore';
import type { OverlaysState } from '@/hooks/useOverlays';
import { questionsHref } from '@/lib/site-nav';
import { CardScreen } from './CardScreen';
import { DrinkRow } from './DrinkRow';
import { MenuEditor } from './MenuEditor';
import { WithSomeoneFooter } from './OverlayBar';
import { Empty, Notice } from './ui';

/**
 * A bar open on the map, in the card: its menu as one list, numbered as the
 * map's pins are (`buildBarView`), with one row open for what to say of it and
 * the pick. Someone with no taste yet gets the menu as printed and the way to
 * have it ranked. Putting a menu in is `MenuEditor`, out only when asked for
 * or when there is nothing to read.
 */
export function MenuView({
  venue,
  view,
  register,
  e,
  isMember,
  signInEnabled,
  onSignIn,
  overlays,
  onBack,
  onQuiz,
}: {
  venue: Venue;
  view: BarView;
  register: Register;
  e: Pick<Explore, 'items' | 'setItems' | 'typedBar' | 'setTypedBar' | 'reading' | 'barFeedback' | 'line' | 'openLine' | 'setOrder' | 'cold' | 'chooseDrink' | 'pick' | 'name'>;
  isMember: boolean;
  signInEnabled: boolean;
  onSignIn?: () => void;
  overlays: Pick<OverlaysState, 'companions' | 'addCompanion' | 'loading' | 'error' | 'clearError'>;
  onBack: () => void;
  onQuiz: () => void;
}) {
  const { items, setItems, barFeedback } = e;
  const { cold } = e;
  const empty = items.length === 0;
  const [editing, setEditing] = useState(empty);

  // A row opened from its pin or the search may be out of sight, and one opened below another moves as that one shuts.
  const list = useRef<HTMLOListElement>(null);
  const { line } = e;
  useEffect(() => {
    if (!line?.name) return;
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    list.current?.querySelector('[data-open]')?.scrollIntoView({ block: 'nearest', behavior });
  }, [line]);

  const toQuiz = (label: string) => (
    <a
      href={questionsHref}
      onClick={(event) => {
        event.preventDefault();
        onQuiz();
      }}
      className="btn btn-primary w-full px-6"
    >
      {label}
    </a>
  );

  const row = ({ item, title, about, price, note, place, removable }: MenuRow) => {
    const open = !!place && place.drink.name === view.open;
    return (
      <DrinkRow
        key={`${item.label}-${item.nonAlcoholic ? 'zero' : 'regular'}`}
        rank={place?.rank ?? ''}
        title={title}
        figure={price ?? undefined}
        note={
          (about || note) && (
            <>
              {about && <span className="block">{about}</span>}
              {note && <span className="block text-foreground">{note}</span>}
            </>
          )
        }
        selected={open}
        expanded={place ? open : undefined}
        onSelect={place ? () => e.openLine(open ? null : place.drink.name) : undefined}
        action={
          editing && removable ? (
            <button
              type="button"
              aria-label={compass.atMenu.remove(item.label)}
              onClick={() => setItems((prev) => prev.filter((i) => !sameLine(i, item)))}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center font-condensed text-title leading-none text-muted-foreground hover:text-foreground"
            >
              &times;
            </button>
          ) : undefined
        }
      >
        {place && (
          <div className="pl-8.5" data-testid="menu-open-row">
            {place.lead && <p className="label-caps text-primary">{compass.atMenu.bestMatch}</p>}
            <p className="mt-1 text-ui">{place.answer}</p>
            {!cold && (
              <button type="button" onClick={() => e.pick(place.drink.name)} className="btn btn-primary mt-3 w-full">
                {chart.pickThis}
              </button>
            )}
            {place.hasCard && (
              <button
                type="button"
                onClick={() => e.chooseDrink(place.drink.name)}
                className="link-caps flex min-h-11 items-center text-secondary hover:underline hover:underline-offset-4"
              >
                {compass.atMenu.about(e.name(place.drink.name))} &rarr;
              </button>
            )}
          </div>
        )}
      </DrinkRow>
    );
  };

  return (
    <CardScreen
      back={{ label: explore.backToStart, onBack }}
      title={view.bar ?? compass.atMenu.homeTitle}
      lede={empty ? compass.atMenu.body : (view.lede ?? undefined)}
      className="pb-6"
    >
      {barFeedback && (
        <div data-testid="bar-reranked" className="mb-4">
          <Notice tone="status">
            {barFeedback.risen ? compass.atMenu.drinkRose(e.name(barFeedback.risen.name), barFeedback.risen.rank) : compass.atMenu.reranked}
          </Notice>
        </div>
      )}
      {e.reading && <p className="mb-3 text-meta text-muted-foreground" role="status">{compass.atMenu.readingDrinks}</p>}
      {cold && !empty && <div className="mb-5">{toQuiz(compass.atMenu.findMine)}</div>}

      {view.orders.length > 0 && (
        <div role="group" aria-label={compass.atMenu.orderLabel} className="segmented mb-4 flex">
          {view.orders.map(({ id, label, on }) => (
            <button key={id} type="button" aria-pressed={on} onClick={() => e.setOrder(id)} className="segment flex-auto px-1">
              {label}
            </button>
          ))}
        </div>
      )}
      {view.rows.length > 0 && (
        <ol ref={list} className="border-t border-foreground" data-testid="menu-list">
          {view.rows.map(row)}
        </ol>
      )}

      {editing && (
        <MenuEditor
          venue={venue}
          bar={view.bar}
          register={register}
          items={items}
          setItems={setItems}
          typedBar={e.typedBar}
          setTypedBar={e.setTypedBar}
          isMember={isMember}
          signInEnabled={signInEnabled}
          onSignIn={onSignIn}
        />
      )}
      {cold && empty && <Empty action={toQuiz(compass.findYours)}>{menu.coldBody}</Empty>}

      <div className="mt-4 border-t border-border pt-2">
        {!empty && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            {editing ? compass.atMenu.editDone : view.published ? compass.atMenu.missing : compass.atMenu.edit}
          </button>
        )}
        {view.placeHref && (
          <a href={view.placeHref} className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground">
            {venuePage.placePageLabel} &rarr;
          </a>
        )}
        <WithSomeoneFooter overlays={overlays} />
      </div>
    </CardScreen>
  );
}
