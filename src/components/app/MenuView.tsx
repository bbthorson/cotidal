import { useId, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { MenuItem, RankedDrink } from '@/lib/drinks/menu-rank';
import type { RisenDrink, Venue } from '@/lib/drinks/open-bar';
import { chart, compass, explore, menu, overlays as overlayCopy, venuePage } from '@/lib/copy';
import { sameLine } from '@/lib/drinks/house-drink';
import { titleOf, type Register } from '@/lib/drinks/register';
import type { UserProfile } from '@/lib/palate/profile';
import type { DrinkType, TableMember } from '@/lib/palate/overlays';
import { appendBarLine, appendBarLines, buildBarView } from '@/lib/views/bar-view';
import type { OverlaysState } from '@/hooks/useOverlays';
import { useMenuCapture } from '@/hooks/useMenuCapture';
import { questionsHref } from '@/lib/site-nav';
import { MenuEntry } from './MenuEntry';
import { MenuLines } from './MenuLines';
import { PostPhoto } from './PostPhoto';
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
  reading = false,
  ranked,
  pinned = null,
  onUnpin,
  barFeedback,
  ratings,
  drinkType,
  reasonFor,
  tableMembers,
  overlays,
  onBack,
  onQuiz,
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
  /** The lines we do not know are being read (`useMenuReadings`). */
  reading?: boolean;
  /** One of the bar's own drinks tapped on the map: chosen here, since it has no card of its own. */
  pinned?: string | null;
  onUnpin: () => void;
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
  onQuiz: () => void;
  onPick: (drinkName: string) => void;
}) {
  const resultId = useId();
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
        register,
      }),
    [venue.name, venue.osmId, typedBar, items, ranked, ratings, drinkType, tableMembers, reasonFor, register]
  );
  const best = view.rankedEntries[0];
  const chosen = view.rankedEntries.find((entry) => entry.name === (pinned ?? choice)) ?? best;

  return (
    <div className="pb-6 motion-safe:animate-in motion-safe:fade-in">
      <button type="button" onClick={onBack} className="link-caps mb-2 flex min-h-11 items-center text-muted-foreground hover:text-foreground">
        &larr; {explore.backToStart}
      </button>
      {chosen && (
        <section id={resultId} className="mb-5 scroll-mt-16" data-testid="menu-recommendation">
          {venue.name && <h1 className="mb-2 font-serif text-ui font-bold">{venue.name}</h1>}
          <SectionTitle>
            {view.bar ? compass.atMenu.rankedAt(view.bar) : compass.atMenu.rankedHome}
          </SectionTitle>
          <div className="mt-3 border border-foreground bg-background px-4 py-3 shadow-mcm">
            <p className="label-caps text-primary">{chosen === best ? compass.atMenu.bestMatch : compass.atMenu.yourChoice}</p>
            <h3 className="mt-1 font-serif text-title leading-tight">{titleOf(register, chosen.name)}</h3>
            <p className="mt-2 text-ui text-foreground">{chosen.answer}</p>
            <button type="button" onClick={() => onPick(chosen.name)} className="btn btn-primary mt-4 w-full">
              {chart.pickThis}
            </button>
          </div>
          <RankedList
            drinks={view.rankedEntries}
            name={(n) => titleOf(register, n)}
            selected={chosen.name}
            onChoose={(name) => {
              setChoice(name);
              if (pinned) onUnpin();
            }}
          />
        </section>
      )}
      {!chosen && <ScreenHeader title={venue.name ?? compass.atMenu.homeTitle} lede={compass.atMenu.body} />}
      {view.placeHref && (
        <a href={view.placeHref} className="link-caps mt-2 inline-block text-secondary hover:underline hover:underline-offset-4">
          {venuePage.placePageLabel} &rarr;
        </a>
      )}
      {barFeedback && (
        <div data-testid="bar-reranked" className="mb-4">
          <Notice tone="status">
            {barFeedback.risen
              ? compass.atMenu.drinkRose(titleOf(register, barFeedback.risen.name), barFeedback.risen.rank)
              : compass.atMenu.reranked}
          </Notice>
        </div>
      )}

      {reading && <p className="mt-3 text-meta text-muted-foreground" role="status">{compass.atMenu.readingDrinks}</p>}
      {profile && !chosen && !reading && items.length > 0 && (
        <p className="mt-3 text-ui" role="status">
          {view.displayRanked.length === 0 && ranked.length > 0 ? compass.atMenu.noFilterMatches : compass.atMenu.noMatches}
        </p>
      )}
      <MenuLines items={items} register={register} profile={profile} onRemove={(item) => setItems((prev) => prev.filter((i) => !sameLine(i, item)))} />
      <div className="mt-4">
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
        {capture.photo && <PostPhoto key={capture.photo.base64} photo={capture.photo} venue={venue} bar={view.bar} items={items} />}
      </div>
      {!profile && (
        <Empty
          action={
            <a href={questionsHref} onClick={(event) => { event.preventDefault(); onQuiz(); }} className="btn btn-primary w-full px-6">
              {compass.findYours}
            </a>
          }
        >
          {menu.coldBody}
        </Empty>
      )}
      {chosen && (
        <a href={`#${resultId}`} className="link-caps flex min-h-11 items-center text-secondary hover:underline">
          {compass.atMenu.resume}
        </a>
      )}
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

      {overlays && overlays.companions.length === 0 && (
        <div className="mt-6 border-t border-border pt-2">
          <WithSomeoneFooter overlays={overlays} />
        </div>
      )}
    </div>
  );
}
