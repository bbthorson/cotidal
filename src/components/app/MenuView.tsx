import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { MenuItem, RankedDrink } from '@/lib/drinks/menu-rank';
import type { RisenDrink } from '@/lib/drinks/open-bar';
import { chart, compass, explore, menu, overlays as overlayCopy, venuePage } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import type { UserProfile } from '@/lib/palate/profile';
import type { DrinkType, TableMember } from '@/lib/palate/overlays';
import { appendBarLine, appendBarLines, buildBarView } from '@/lib/views/bar-view';
import type { Venue } from '@/hooks/useExplore';
import type { OverlaysState } from '@/hooks/useOverlays';
import { useMenuCapture } from '@/hooks/useMenuCapture';
import { questionsHref } from '@/lib/site-nav';
import { MenuEntry } from './MenuEntry';
import { MenuLines } from './MenuLines';
import { WithSomeoneFooter } from './OverlayBar';
import { RankedList } from './RankedList';
import { Empty, Notice, Readout, ScreenHeader, SectionTitle } from './ui';

/**
 * A bar open on the map, in the card: draws the `buildBarView` view model
 * (typed/pasted/photographed lines, region footprint, ranked drinks, and pick
 * action).
 */
export function MenuView({
  venue,
  register,
  profile,
  isMember = false,
  signInEnabled = false,
  onSignIn,
  items,
  setItems,
  typedBar,
  setTypedBar,
  ranked,
  barFeedback,
  ratings,
  drinkType,
  reasonFor,
  tableMembers,
  overlays,
  onBack,
  onPick,
}: {
  venue: Venue;
  register: Register;
  profile: UserProfile | null;
  isMember?: boolean;
  signInEnabled?: boolean;
  onSignIn?: () => void;
  items: MenuItem[];
  setItems: Dispatch<SetStateAction<MenuItem[]>>;
  /** A menu with no bar to start from can still say which bar it is. */
  typedBar: string;
  setTypedBar: (name: string) => void;
  /** The menu's placed drinks, ranked: the pins on the map, numbered the same. */
  ranked: RankedDrink[];
  /** Set when returning to this bar after rating a pour here: names which drink rose. */
  barFeedback?: { risen: RisenDrink | null } | null;
  /** Latest 1–9 rating per drink name, shown beside rated rows ("Manhattan · 9"). */
  ratings?: ReadonlyMap<string, number>;
  /** Optional drink type chip active in the overlay row. */
  drinkType?: DrinkType | null;
  reasonFor: (drink: RankedDrink['drink']) => string;
  /** When a friend/table overlay is active, rank this bar's placed drinks for the group. */
  tableMembers?: TableMember[];
  /** Companion controls for the quiet bottom trigger when no companions are active yet. */
  overlays?: Pick<OverlaysState, 'companions' | 'addCompanion' | 'loading' | 'error' | 'clearError'>;
  onBack: () => void;
  onPick: (drinkName: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const capture = useMenuCapture(isMember, register, setItems);

  const view = useMemo(
    () =>
      buildBarView({
        venueName: venue.name,
        venueOsmId: venue.osmId,
        typedBar,
        items,
        ranked,
        ratings,
        drinkType,
        tableMembers,
        reasonFor,
      }),
    [venue.name, venue.osmId, typedBar, items, ranked, ratings, drinkType, tableMembers, reasonFor]
  );
  const chosen = choice ?? view.displayRanked[0]?.name;

  return (
    <div className="pb-6 motion-safe:animate-in motion-safe:fade-in">
      <button type="button" onClick={onBack} className="link-caps mb-2 flex min-h-11 items-center text-muted-foreground hover:text-foreground">
        &larr; {explore.backToStart}
      </button>
      <ScreenHeader
        title={venue.name ?? compass.atMenu.homeTitle}
        lede={compass.atMenu.body}
      />
      {view.placeHref && (
        <a
          href={view.placeHref}
          className="link-caps mt-2 inline-block text-secondary hover:underline hover:underline-offset-4"
        >
          {venuePage.placePageLabel} &rarr;
        </a>
      )}

      {!profile ? (
        // Without a coordinate there is nothing to rank against: say what it needs.
        <Empty
          action={
            <a href={questionsHref} className="btn btn-primary w-full px-6">
              {compass.findYours}
            </a>
          }
        >
          {menu.coldBody}
        </Empty>
      ) : (
        <>
          {barFeedback && (
            <div data-testid="bar-reranked" className="mb-4">
              <Notice tone="status">
                {barFeedback.risen
                  ? compass.atMenu.drinkRose(titleOf(register, barFeedback.risen.name), barFeedback.risen.rank)
                  : compass.atMenu.reranked}
              </Notice>
            </div>
          )}

          {venue.name === null && (
            <label className="mb-4 flex flex-col gap-1.5">
              <span className="label-caps">{compass.atMenu.barLabel}</span>
              <input
                value={typedBar}
                onChange={(e) => setTypedBar(e.target.value)}
                maxLength={200}
                autoComplete="off"
                className="field min-h-11"
              />
            </label>
          )}

          <MenuEntry
            register={register}
            capture={capture}
            signInEnabled={signInEnabled}
            onSignIn={onSignIn}
            onAddLine={(line) => setItems((prev) => appendBarLine(prev, line, register))}
            onAddLines={(text) => setItems((prev) => appendBarLines(prev, text, register))}
          />

          <MenuLines items={items} register={register} profile={profile} onRemove={(item) => setItems((prev) => prev.filter((i) => i !== item))} />

          {view.footprint.placedCount >= 2 && (
            <section className="mt-6" data-testid="bar-footprint">
              <SectionTitle
                aside={
                  view.footprint.blindSpots.length > 0
                    ? overlayCopy.footprintBlindSpots(view.footprint.blindSpots.map((b) => b.name))
                    : overlayCopy.footprintBalanced
                }
              >
                {overlayCopy.footprintTitle}
              </SectionTitle>
              <Readout
                className="border-t-0"
                cells={view.footprint.coverage
                  .filter((c) => c.count > 0)
                  .map((c) => ({ label: c.name, value: `${c.count} (${c.percent}%)`, figure: true }))}
              />
            </section>
          )}

          {view.rankedEntries.length > 0 && (
            <section className="mt-6">
              <SectionTitle aside={view.isGroup && tableMembers ? overlayCopy.groupMenuNote(tableMembers.length) : undefined}>
                {view.bar ? compass.atMenu.rankedAt(view.bar) : compass.atMenu.rankedHome}
              </SectionTitle>
              <p className="mt-2 text-meta text-muted-foreground">{compass.atMenu.rankedBody}</p>
              <RankedList
                drinks={view.rankedEntries}
                name={(n) => titleOf(register, n)}
                selected={chosen}
                onChoose={setChoice}
              />
              <button type="button" onClick={() => chosen && onPick(chosen)} className="btn btn-primary mt-6 w-full">
                {chart.pickThis}
              </button>
            </section>
          )}

          {overlays && overlays.companions.length === 0 && (
            <div className="mt-6 border-t border-border pt-2">
              <WithSomeoneFooter overlays={overlays} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
