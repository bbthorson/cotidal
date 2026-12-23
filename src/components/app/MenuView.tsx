import { useEffect, useRef, useState } from 'react';
import { compass, menu, venuePage, waitingPick } from '@/lib/copy';
import { sameLine } from '@/lib/drinks/house-drink';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import type { BarView, MenuRow } from '@/lib/views/bar-view';
import type { Explore } from '@/hooks/useExplore';
import { useMenuCapture } from '@/hooks/useMenuCapture';
import { questionsHref } from '@/lib/site-nav';
import { CardScreen, type Place } from './CardScreen';
import { DrinkRow } from './DrinkRow';
import { MenuEditor } from './MenuEditor';
import { Empty, Notice } from './ui';

/**
 * A bar open on the map, in the card: its menu as one list, numbered as the
 * map's pins are (`buildBarView`), one row opening at a tap for what to say of
 * it. The button picks a drink, then rates it, and the menu stays. Someone with no taste yet gets the menu as printed and the way to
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
  place,
  scan = false,
  onQuiz,
}: {
  venue: Venue;
  view: BarView;
  register: Register;
  e: Pick<Explore, 'items' | 'setItems' | 'typedBar' | 'setTypedBar' | 'reading' | 'barFeedback' | 'line' | 'openLine' | 'cold' | 'chooseDrink' | 'pick' | 'ratePick' | 'dropPick' | 'name'>;
  isMember: boolean;
  signInEnabled: boolean;
  place: Place;
  /** Opened to scan a menu: the camera opens with it. */
  scan?: boolean;
  onQuiz: () => void;
}) {
  const { items, setItems, barFeedback } = e;
  const { cold } = e;
  const empty = items.length === 0;
  const [editing, setEditing] = useState(empty);
  const capture = useMenuCapture(isMember, register, setItems);
  const { start } = capture;
  const toScan = useRef(scan);
  useEffect(() => {
    if (!toScan.current) return;
    toScan.current = false;
    start();
  }, [start]);
  /** An empty menu's button is the scan, for a member who can. */
  const scanInFoot = empty && isMember && !cold;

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
      className="btn btn-primary w-full"
    >
      {label}
    </a>
  );

  const row = ({ item, title, about, price, note, place, picked, removable }: MenuRow) => {
    const open = !!place && place.drink.name === view.open;
    return (
      <DrinkRow
        key={`${item.label}-${item.nonAlcoholic ? 'zero' : 'regular'}`}
        rank={place?.rank ?? ''}
        title={title}
        figure={price ?? undefined}
        note={
          note ?? about ?? undefined
        }
        selected={open}
        lead={place?.lead}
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
            {about && note && <p className="text-ui text-muted-foreground">{about}</p>}
            {place.answer && <p className="mt-1 text-ui">{place.answer}</p>}
            {picked && (
              <button type="button" onClick={e.dropPick} className="link-quiet flex">
                {waitingPick.didntHave}
              </button>
            )}
            {place.hasCard && (
              <button
                type="button"
                onClick={() => e.chooseDrink(place.drink.name)}
                className="link-go flex"
              >
                {compass.atMenu.about(e.name(place.drink.name))} &rarr;
              </button>
            )}
          </div>
        )}
      </DrinkRow>
    );
  };

  const { action } = view;
  return (
    <CardScreen
      place={place}
      title={view.bar ?? compass.atMenu.homeTitle}
      line={empty ? compass.atMenu.body : (view.lede ?? undefined)}
      action={
        cold ? (
          toQuiz(empty ? compass.findYours : compass.atMenu.findMine)
        ) : scanInFoot ? (
          <button type="button" disabled={capture.scanning} onClick={start} className="btn btn-primary w-full">
            {capture.scanning ? compass.atMenu.scanningPhoto : compass.atMenu.scan}
          </button>
        ) : action ? (
          <button type="button" onClick={() => (action.kind === 'rate' ? e.ratePick() : e.pick(action.name))} className="btn btn-primary w-full">
            <span className="truncate">{compass.atMenu[action.kind](action.title)}</span>
          </button>
        ) : undefined
      }
    >
      {barFeedback && (
        <div data-testid="bar-reranked" className="my-3">
          <Notice tone="status">
            {barFeedback.risen ? compass.atMenu.drinkRose(e.name(barFeedback.risen.name), barFeedback.risen.rank) : compass.atMenu.reranked}
          </Notice>
        </div>
      )}
      {e.reading && <p className="my-3 text-meta text-muted-foreground" role="status">{compass.atMenu.readingDrinks}</p>}

      {view.rows.length > 0 && (
        <ol ref={list} data-testid="menu-list">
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
          capture={capture}
          scanInFoot={scanInFoot}
          signInEnabled={signInEnabled}
        />
      )}
      {cold && empty && <Empty>{menu.coldBody}</Empty>}

      <div className="mt-4 border-t border-border pt-2">
        {!empty && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className="link-quiet flex"
          >
            {editing ? compass.atMenu.editDone : view.published ? compass.atMenu.missing : compass.atMenu.edit}
          </button>
        )}
        {view.placeHref && (
          <a href={view.placeHref} className="link-go flex">
            {venuePage.placePageLabel} &rarr;
          </a>
        )}
      </div>
    </CardScreen>
  );
}
