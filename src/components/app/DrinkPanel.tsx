import type { Drink } from '@/lib/drinks/data';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { chart, compare as compareCopy, drinks, recollection } from '@/lib/copy';
import { formatCoordinate, regionPath } from '@/lib/map/coordinates';
import { questionsHref } from '@/lib/site-nav';
import type { Register } from '@/lib/drinks/register';
import { usePrerendered } from '@/hooks/usePrerendered';
import { drinkEntryPath, type DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { Side } from '@/lib/palate/compare';
import { buildDrinkView } from '@/lib/views/drink-view';
import type { Venue } from '@/lib/drinks/open-bar';
import { Comparison } from './Comparison';
import { DrinkEntry } from './DrinkEntry';
import { DrinkRating } from './DrinkRating';
import { Readout } from './ui';
import { CardScreen } from './CardScreen';

export interface DrinkPanelProps {
  drink: Drink;
  initialEntry: DrinkEntryData | null;
  register: Register;
  name: (drinkName: string) => string;
  cold: boolean;
  side: Side | null;
  reason: string | null;
  lastPour: PourRecord | undefined;
  /** What you last said of it from memory. */
  recalled: RecollectionRecord | undefined;
  sameSpot: Drink[];
  venue: Venue | null;
  /** The screen under this one, by name: where the way out goes. */
  back: string;
  onClose: () => void;
  onChooseDrink: (drinkName: string) => void;
  /** Open the full rating form: on this drink at the open bar, or (`elsewhere`) with no place said. */
  onRate: (drinkName: string, opts?: { openDetail?: boolean; elsewhere?: boolean }) => void;
  /** One tap on the rating row: logs the pour where `ratingPlace` says, and shows what it moved. */
  onQuickRate: (drinkName: string, hedonic: number) => void;
  /** One tap on the rating row with From memory chosen: no pour, and no reveal. */
  onRemember: (drinkName: string, hedonic: number) => void;
  /** This drink was just rated from memory. */
  remembered: string | null;
  /** Where a tap on the rating row logs the pour: the open bar's name, or null for at home. */
  ratingPlace: string | null;
  isMember: boolean;
  submitting?: boolean;
  error?: string | null;
  onPick: (drinkName: string) => void;
  onQuiz: () => void;
}

/**
 * A drink, opened in the card: draws the `buildDrinkView` view model (position,
 * comparison against your terrain, what you last said of it, neighbours, and actions).
 */
export function DrinkPanel({
  drink,
  initialEntry,
  register,
  name,
  cold,
  side,
  reason,
  lastPour,
  recalled,
  sameSpot,
  venue,
  back,
  onClose,
  onChooseDrink,
  onRate,
  onQuickRate,
  onRemember,
  remembered,
  ratingPlace,
  isMember,
  submitting,
  error,
  onPick,
  onQuiz,
}: DrinkPanelProps) {
  const slug = register[drink.name]?.slug;
  const entry = usePrerendered(slug ? drinkEntryPath(slug) : null, initialEntry && { path: drinkEntryPath(initialEntry.slug), data: initialEntry });
  const { region, comparison, neighbours, kind, lastLine, recalledLine } = buildDrinkView({ drink, side, lastPour, recalled, name, build: register[drink.name]?.build });

  const said = [
    { label: chart.lastPour, line: lastLine },
    { label: recollection.lastLabel, line: recalledLine },
  ].filter((s) => s.line);

  return (
    <CardScreen
      back={{ label: back, onBack: onClose }}
      title={name(drink.name)}
      line={kind}
      action={
        cold ? (
          <a
            href={questionsHref}
            onClick={(ev) => {
              // In place: the drink stays open, and is where the questions finish.
              ev.preventDefault();
              onQuiz();
            }}
            className="btn btn-primary w-full"
          >
            {chart.findYours}
          </a>
        ) : (
          <button type="button" onClick={() => onPick(drink.name)} className="btn btn-primary w-full">
            {chart.pickThis}
          </button>
        )
      }
      header={
        <Readout
          className="mt-3"
          cells={[
            { label: drinks.coordinateLabel, value: formatCoordinate(drink.x, drink.y), figure: true },
            { label: region.axis, value: region.name, href: regionPath(region.id) },
          ]}
        />
      }
    >

      {(cold || !side) && <p className="mt-4 text-ui text-muted-foreground">{chart.coldDrinkPrompt}</p>}

      {comparison && (
        <Comparison
          comparison={comparison}
          whose={compareCopy.yours}
          who={compareCopy.you}
          reason={reason}
        />
      )}

      {said.length > 0 && (
        <dl className="mt-3 border-t border-border pt-1">
          {said.map(({ label, line }) => (
            <div key={label} className="dot-leader py-1.5">
              <dt className="text-meta text-muted-foreground">{label}</dt>
              <span aria-hidden="true" className="leader" />
              <dd className="font-condensed text-ui font-semibold">{line}</dd>
            </div>
          ))}
        </dl>
      )}

      {sameSpot.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="label-caps">{chart.sameSpot}</span>
          {sameSpot.map((d) => (
            <button key={d.name} type="button" onClick={() => onChooseDrink(d.name)} className="chip">
              {name(d.name)}
            </button>
          ))}
        </div>
      )}

      {cold ? (
        <button type="button" onClick={() => onRate(drink.name)} className="link-caps flex min-h-11 items-center self-start text-secondary hover:underline hover:underline-offset-4">
          {chart.logThis} &rarr;
        </button>
      ) : (
        <div className="mt-4">
          <DrinkRating
            key={drink.name}
            atBar={!!venue}
            place={ratingPlace}
            isMember={isMember}
            submitting={submitting}
            error={error}
            remembered={remembered}
            onPour={(n) => onQuickRate(drink.name, n)}
            onMemory={(n) => onRemember(drink.name, n)}
            onForm={(opts) => onRate(drink.name, opts)}
          />
        </div>
      )}

      {entry?.name === drink.name && (
        <>
          <p className="mt-6 font-serif text-ui italic text-foreground">{entry.summary}</p>
          <DrinkEntry entry={entry} neighbours={neighbours} onSelect={onChooseDrink} />
        </>
      )}
    </CardScreen>
  );
}
