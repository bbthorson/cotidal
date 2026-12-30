import { useEffect, useRef, useState } from 'react';
import { compass, menu, venuePage, waitingPick } from '@/lib/copy';
import { sameLine } from '@/lib/drinks/house-drink';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import { questionsHref, signIn } from '@/lib/site-nav';
import type { BarView, MenuRow } from '@/lib/views/bar-view';
import type { Explore } from '@/hooks/useExplore';
import { useMenuCapture } from '@/hooks/useMenuCapture';
import { QuestionsLink } from './QuestionsLink';
import { CardScreen, type Place } from './CardScreen';
import { DrinkRow } from './DrinkRow';
import { FirstGuess, GuessQuestion } from './FirstGuess';
import { MenuEditor } from './MenuEditor';
import { Empty, Notice } from './ui';

/**
 * A bar open on the map, in the card: its menu as one list, numbered as the
 * map's pins are (`buildBarView`), one row opening at a tap for what to say of
 * it. The button picks a drink, then rates it, and the menu stays. Someone with
 * no taste yet gets the menu as printed, and a button that asks two questions
 * with the answers over the map, and ranks it (`FirstGuess.tsx`). Putting a menu in is `MenuEditor`, out only when asked for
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
  asking,
  scan = false,
}: {
  venue: Venue;
  view: BarView;
  register: Register;
  e: Pick<Explore, 'items' | 'setItems' | 'typedBar' | 'setTypedBar' | 'reading' | 'barFeedback' | 'line' | 'openLine' | 'cold' | 'chooseDrink' | 'pick' | 'ratePick' | 'dropPick' | 'name' | 'guess'>;
  isMember: boolean;
  signInEnabled: boolean;
  place: Place;
  /** The two questions are up, their answers over the map: the menu waits for both. */
  asking: boolean;
  /** Opened to scan a menu: the camera opens with it. */
  scan?: boolean;
}) {
  const { items, setItems, barFeedback } = e;
  const { cold, guess } = e;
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

  const row = ({ item, title, about, price, note, place, picked, removable }: MenuRow) => {
    const open = !!place?.open;
    return (
      <DrinkRow
        key={`${item.printed ?? item.label}-${item.nonAlcoholic ? 'zero' : 'regular'}`}
        rank={place?.rank ?? ''}
        title={title}
        figure={price ?? undefined}
        note={
          note ?? about ?? undefined
        }
        selected={open}
        lead={place?.lead}
        expanded={place ? open : undefined}
        onSelect={place ? () => e.openLine(open ? null : place.key) : undefined}
        action={
          editing && removable ? (
            <button
              type="button"
              aria-label={compass.atMenu.remove(item.printed ?? item.label)}
              onClick={() => setItems((prev) => prev.filter((i) => !sameLine(i, item)))}
              className="btn-remove"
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
                onClick={() => e.chooseDrink(place.drink.name, place.brand)}
                className="link-go flex"
              >
                {place.brand ? compass.atMenu.aboutBrand(place.brand) : compass.atMenu.about(e.name(place.drink.name))} &rarr;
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
      line={empty ? compass.atMenu.body : asking ? undefined : (view.lede ?? undefined)}
      action={
        asking ? undefined : cold && view.pins.length > 0 ? (
          <button type="button" onClick={guess.start} className="btn btn-primary w-full">{compass.atMenu.findMine}</button>
        ) : cold ? (
          <QuestionsLink className="btn btn-primary w-full">{compass.findYours}</QuestionsLink>
        ) : view.guess && view.sample ? (
          <a href={questionsHref} className="btn btn-primary w-full">{compass.atMenu.guess.keepBuilding}</a>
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
      {asking && <GuessQuestion guess={guess} />}
      {!asking && view.guess && <FirstGuess guess={view.guess} sample={view.sample} landed={guess.landed} />}
      {action?.kind === 'rate' && !isMember && signInEnabled && !view.sample && (
        <a href={signIn.href} className="link-go flex">{compass.atMenu.guess.keep} &rarr;</a>
      )}
      {barFeedback && (
        <div data-testid="bar-reranked" className="my-3">
          <Notice tone="status">
            {barFeedback.risen ? compass.atMenu.drinkRose(e.name(barFeedback.risen.name), barFeedback.risen.rank) : compass.atMenu.reranked}
          </Notice>
        </div>
      )}
      {e.reading && <p className="my-3 text-meta text-muted-foreground" role="status">{compass.atMenu.readingDrinks}</p>}

      {!asking && view.rows.length > 0 && (
        <ol ref={list} data-testid="menu-list">
          {view.rows.map(row)}
        </ol>
      )}

      {!asking && editing && (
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

      {!asking && (
        <div className="pt-4">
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
      )}
    </CardScreen>
  );
}
