import type { ReactNode } from 'react';
import { compare as compareCopy, explore, known, overlays as overlayCopy, publicMap } from '@/lib/copy';
import { TOP } from '@/lib/palate/overlap';
import type { Explore } from '@/hooks/useExplore';
import type { HomeList, HomeLists } from '@/hooks/useHomeLists';
import type { OverlaysState } from '@/hooks/useOverlays';
import { Comparison } from './Comparison';
import { RankedList } from './RankedList';
import { Readout, SectionTitle } from './ui';

type Lists = Pick<Explore, 'name' | 'selected' | 'chooseDrink' | 'setHover'>;

/** One of where to next's lists, under its title. */
export function HomeSection({ list, e, children }: { list: HomeList; e: Lists; children?: ReactNode }) {
  return (
    <>
      <SectionTitle aside={list.aside}>{list.title}</SectionTitle>
      {children}
      <RankedList drinks={list.drinks} name={e.name} selected={e.selected} lead={list.lead} empty={list.empty} onChoose={e.chooseDrink} onHover={e.setHover} />
    </>
  );
}

/**
 * Where to next, under its title: stacked solo lanes (`Wheelhouse` and `Worth
 * a shot` from `useHomeLists`), what is inside the area chosen, or the table's
 * picks with others on the map, plus quiet ways to `Rate drinks you know` and,
 * for a guest, to their pours at the bottom.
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
  home: HomeLists;
  /** A guest's pours, which only this device has; a member's are in the menu. */
  onPours?: () => void;
  /** Over the lists: a pick waiting to be rated, and the way to a bar's menu. */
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
        <section className="card-section" data-testid="overlay-table-picks">
          <HomeSection list={home.lists[0]} e={e}>
            {contrast && (
              <Readout
                className="border-t-0"
                cells={[
                  { label: overlayCopy.tableContrast, value: `${contrast.first} · ${contrast.second}` },
                  { label: publicMap.betweenLabel(contrast.first, contrast.second), value: publicMap.inCommon(contrast.inCommon, TOP) },
                ]}
              />
            )}
          </HomeSection>
        </section>
      ) : (
        <div className="card-stack mt-4">
          {home.lists.map((l) => (
            <section key={l.title} className="card-section">
              <HomeSection list={l} e={e} />
            </section>
          ))}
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
        {onPours && (
          <button type="button" onClick={onPours} data-testid="open-pours" className="link-go flex">
            {explore.yoursTitle} &rarr;
          </button>
        )}
      </div>
    </>
  );
}
