import type { ReactNode } from 'react';
import { compare as compareCopy, explore, known, overlays as overlayCopy, publicMap } from '@/lib/copy';
import { publicMapPath } from '@/lib/atproto/paths';
import { TOP } from '@/lib/palate/overlap';
import type { Explore } from '@/hooks/useExplore';
import type { HomeList, HomeLists } from '@/hooks/useHomeLists';
import type { OverlaysState } from '@/hooks/useOverlays';
import { Comparison } from './Comparison';
import { WithSomeoneFooter } from './OverlayBar';
import { RankedList } from './RankedList';
import { Readout, SectionTitle } from './ui';

/**
 * Where to next: stacked solo lanes (`Wheelhouse` and `Worth a shot` from
 * `useHomeLists`), or the table's picks when deciding with others, plus quiet
 * secondary actions (`Deciding with someone?`, `Rate drinks you know` and
 * `Your pours`) at the bottom.
 */
export function HomePanel({
  e,
  overlays,
  home,
  member,
}: {
  e: Pick<Explore, 'name' | 'selected' | 'chooseDrink' | 'setHover' | 'openPours' | 'known'>;
  overlays: OverlaysState;
  home: HomeLists;
  member: { did: string; handle: string | null } | null;
}) {
  const list = (l: HomeList, after?: ReactNode) => (
    <>
      <SectionTitle aside={l.aside}>{l.title}</SectionTitle>
      {after}
      <RankedList drinks={l.drinks} name={e.name} selected={e.selected} lead={l.lead} empty={l.empty} onChoose={e.chooseDrink} onHover={e.setHover} />
    </>
  );
  const contrast = overlays.tableContrast;

  return (
    <div className="pt-3">
      {/* The card's head says where you are and each section names itself, so the title is for a screen reader alone. */}
      <h1 className="sr-only">{explore.heading}</h1>

      {overlays.lens === 'with' && overlays.comparison && overlays.companions[0] && (
        <section className="mt-4" data-testid="overlay-with-comparison">
          <Comparison
            comparison={overlays.comparison}
            whose={compareCopy.yours}
            who={compareCopy.you}
            other={`@${overlays.companions[0].handle}`}
            pair={(drink) => ({ title: e.name(drink.name) })}
            name={e.name}
          />
        </section>
      )}

      {home.kind === 'table' ? (
        <section className="mt-4" data-testid="overlay-table-picks">
          {list(
            home.lists[0],
            contrast && (
              <Readout
                className="border-t-0"
                cells={[
                  { label: overlayCopy.tableContrast, value: `${contrast.first} · ${contrast.second}` },
                  { label: publicMap.betweenLabel(contrast.first, contrast.second), value: publicMap.inCommon(contrast.inCommon, TOP) },
                ]}
              />
            )
          )}
        </section>
      ) : (
        <div className="mt-4 space-y-6">
          {home.lists.map((l) => (
            <section key={l.title}>{list(l)}</section>
          ))}
        </div>
      )}

      <div className="mt-6 border-t border-border pt-2">
        <WithSomeoneFooter overlays={overlays} />
        <button
          type="button"
          onClick={e.known.start}
          data-testid="open-known"
          className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground"
        >
          {known.link} &rarr;
        </button>
        {member ? (
          <a
            href={`${publicMapPath(member.handle ?? member.did)}#yours`}
            data-testid="open-your-pours"
            className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            {explore.yoursTitle} &rarr;
          </a>
        ) : (
          <button
            type="button"
            onClick={e.openPours}
            data-testid="open-your-pours"
            className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            {explore.yoursTitle} &rarr;
          </button>
        )}
      </div>
    </div>
  );
}
