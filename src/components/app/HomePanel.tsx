import type { ReactNode } from 'react';
import { compare as compareCopy, explore, known, overlays as overlayCopy, publicMap } from '@/lib/copy';
import { TOP } from '@/lib/palate/overlap';
import type { HomeListView } from '@/lib/views/home-view';
import type { Explore } from '@/hooks/useExplore';
import type { OverlaysState } from '@/hooks/useOverlays';
import { Comparison } from './Comparison';
import { NearList } from './Near';
import { QuestionsLink } from './QuestionsLink';
import { RankedList } from './RankedList';
import { Readout, SectionTitle } from './ui';

/** How many bars near you home lists; the title has the rest. */
const HOME_BARS = 3;

type Lists = Pick<Explore, 'name' | 'selected' | 'chooseDrink' | 'setHover'>;

/** The table's picks, under their title. */
export function TablePicks({ home, e, children }: { home: HomeListView; e: Lists; children?: ReactNode }) {
  return (
    <section className="card-section" data-testid="overlay-table-picks">
      <SectionTitle aside={overlayCopy.tableNote}>{overlayCopy.tableTitle}</SectionTitle>
      {children}
      <RankedList drinks={home.drinks} name={e.name} selected={e.selected} lead empty={home.empty} onChoose={e.chooseDrink} onHover={e.setHover} />
    </section>
  );
}

/**
 * The drinks with no bar chosen, straight under the card's title: what to try
 * next, numbered as the map's pins are (`buildHomeList`), or with others on the
 * map the best for everyone, then where the two of you part. Under the first few
 * drinks with nobody else, the bars near you: where you might be, a tap from the
 * menu there. Then quiet ways to `Rate drinks you
 * know`, to more questions and, for a guest, to their pours.
 */
export function HomePanel({
  e,
  overlays,
  home,
  onMoreDrinks,
  onMoreBars,
  onPours,
  menu,
  lead,
}: {
  e: Lists & Pick<Explore, 'known' | 'nearby' | 'openBar'>;
  overlays: OverlaysState;
  home: HomeListView;
  onMoreDrinks: () => void;
  /** Every place: the rest of the bars near you, and your own. */
  onMoreBars: () => void;
  /** A guest's pours, which only this device has; a member's are in the menu. */
  onPours?: () => void;
  /** With others on the map: a menu to choose from, while the main button picks from this list. */
  menu?: ReactNode;
  /** Over the list: a pick waiting to be rated. */
  lead: ReactNode;
}) {
  const contrast = overlays.tableContrast;

  return (
    <>
      {lead}

      {home.kind === 'table' ? (
        <>
          <TablePicks home={home} e={e}>
            {contrast && (
              <Readout
                className="border-t-0"
                cells={[
                  { label: overlayCopy.tableContrast, value: `${contrast.first} · ${contrast.second}` },
                  { label: publicMap.betweenLabel(contrast.first, contrast.second), value: publicMap.inCommon(contrast.inCommon, TOP) },
                ]}
              />
            )}
          </TablePicks>
          {menu}
          {overlays.lens === 'with' && overlays.comparison && overlays.companions[0] && (
            <div data-testid="overlay-with-comparison">
              <Comparison
                comparison={overlays.comparison}
                whose={compareCopy.yours}
                who={compareCopy.you}
                other={`@${overlays.companions[0].handle}`}
                pair={(drink) => ({ title: e.name(drink.name) })}
                name={e.name}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <div data-testid="home-list">
            <RankedList drinks={home.drinks} name={e.name} selected={e.selected} lead empty={home.empty} onChoose={e.chooseDrink} onHover={e.setHover} />
          </div>
          {home.more > 0 && (
            <button type="button" onClick={onMoreDrinks} data-testid="more-drinks" className="link-go flex">
              {explore.moreDrinks} &rarr;
            </button>
          )}
          <NearList nearby={e.nearby} most={HOME_BARS} onMore={onMoreBars} onOpen={(b) => e.openBar({ name: b.name, at: { lat: b.lat, lon: b.lon }, osmId: b.id })} />
        </>
      )}

      <div className="pt-6">
        <button
          type="button"
          onClick={e.known.start}
          data-testid="open-known"
          className="link-go flex"
        >
          {known.link} &rarr;
        </button>
        <QuestionsLink testId="more-questions" className="link-go flex">
          {explore.moreQuestions} &rarr;
        </QuestionsLink>
        {onPours && (
          <button type="button" onClick={onPours} data-testid="open-pours" className="link-go flex">
            {explore.yoursTitle} &rarr;
          </button>
        )}
      </div>
    </>
  );
}
