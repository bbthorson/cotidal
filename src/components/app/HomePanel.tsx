import type { ReactNode } from 'react';
import { compare as compareCopy, explore, known, overlays as overlayCopy, publicMap } from '@/lib/copy';
import { TOP } from '@/lib/palate/overlap';
import type { HomeListView } from '@/lib/views/home-view';
import type { Explore } from '@/hooks/useExplore';
import type { OverlaysState } from '@/hooks/useOverlays';
import { Comparison } from './Comparison';
import { QuestionsLink } from './QuestionsLink';
import { RankedList } from './RankedList';
import { Readout, SectionTitle } from './ui';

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
 * next, numbered as the map's pins are (`buildHomeList`), or the table's picks
 * with others on the map; then quiet ways to `Rate drinks you know`, to more
 * questions and, for a guest, to their pours.
 */
export function HomePanel({
  e,
  overlays,
  home,
  onPours,
  lead,
}: {
  e: Lists & Pick<Explore, 'known'>;
  overlays: OverlaysState;
  home: HomeListView;
  /** A guest's pours, which only this device has; a member's are in the menu. */
  onPours?: () => void;
  /** Over the list: a pick waiting to be rated. */
  lead: ReactNode;
}) {
  const contrast = overlays.tableContrast;

  return (
    <>
      {lead}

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

      {home.kind === 'table' ? (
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
      ) : (
        <div data-testid="home-list">
          <RankedList drinks={home.drinks} name={e.name} selected={e.selected} lead empty={home.empty} onChoose={e.chooseDrink} onHover={e.setHover} />
        </div>
      )}

      <div className="mt-6 border-t border-border pt-2">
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
