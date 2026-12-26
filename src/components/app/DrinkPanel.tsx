import type { Drink } from '@/lib/drinks/data';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { chart, compare as compareCopy, drinks, recollection } from '@/lib/copy';
import { formatCoordinate, regionPath } from '@/lib/map/coordinates';
import { QuestionsLink } from './QuestionsLink';
import type { Register } from '@/lib/drinks/register';
import { usePrerendered } from '@/hooks/usePrerendered';
import { drinkEntryPath, type DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { Side } from '@/lib/palate/compare';
import { buildDrinkView } from '@/lib/views/drink-view';
import type { Venue } from '@/lib/drinks/open-bar';
import { Comparison, NoComparison } from './Comparison';
import { DrinkEntry } from './DrinkEntry';
import { DrinkRating } from './DrinkRating';
import { Readout } from './ui';
import { CardScreen } from './CardScreen';

export interface DrinkPanelProps {
  drink: Drink;
  /** The brand it was opened as, which is what a rating or a pick of it is kept under. */
  brand: string | null;
  initialEntry: DrinkEntryData | null;
  register: Register;
  name: (drinkName: string) => string;
  cold: boolean;
  side: Side | null;
  reason: string | null;
  lastPour: PourRecord | undefined;
  /** What you last said of it from memory. */
  recalled: RecollectionRecord | undefined;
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
}

/**
 * A drink, opened in the card (docs/design-system.md, One order): what it is,
 * where it sits on your map with what you said of it and a way to rate it,
 * then `DrinkEntry`. Draws the `buildDrinkView` view model.
 */
export function DrinkPanel({
  drink,
  brand,
  initialEntry,
  register,
  name,
  cold,
  side,
  reason,
  lastPour,
  recalled,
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
}: DrinkPanelProps) {
  const slug = register[drink.name]?.slug;
  const entry = usePrerendered(slug ? drinkEntryPath(slug) : null, initialEntry && { path: drinkEntryPath(initialEntry.slug), data: initialEntry });
  const called = brand ?? drink.name;
  const { title, region, comparison, neighbours, kind, lastLine, recalledLine } = buildDrinkView({ drink, brand, side, lastPour, recalled, name, build: register[drink.name]?.build });

  const said = [
    { label: chart.lastPour, line: lastLine },
    { label: recollection.lastLabel, line: recalledLine },
  ].filter((s) => s.line);

  return (
    <CardScreen
      back={{ label: back, onBack: onClose }}
      title={title}
      line={kind}
      action={
        cold ? (
          <div className="flex flex-col short:flex-row short:items-center short:gap-5">
            {/* Here, not down the card: on a small phone the map leaves it no room above the foot. Beside the button on a short one, so the title shows. */}
            <button type="button" onClick={() => onRate(called)} className="link-go flex short:shrink-0">
              {chart.logThis} &rarr;
            </button>
            <QuestionsLink className="btn btn-primary w-full short:flex-1">
              {chart.findYours}
            </QuestionsLink>
          </div>
        ) : (
          <button type="button" onClick={() => onPick(called)} className="btn btn-primary w-full">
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
      {cold || !comparison ? (
        <NoComparison>{chart.coldDrinkPrompt}</NoComparison>
      ) : (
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

      {!cold && (
        <div className="mt-4">
          <DrinkRating
            key={called}
            atBar={!!venue}
            place={ratingPlace}
            isMember={isMember}
            submitting={submitting}
            error={error}
            remembered={remembered}
            onPour={(n) => onQuickRate(called, n)}
            onMemory={(n) => onRemember(called, n)}
            onForm={(opts) => onRate(called, opts)}
          />
        </div>
      )}

      <DrinkEntry entry={entry?.name === drink.name ? entry : null} neighbours={neighbours} lead onSelect={onChooseDrink} />
    </CardScreen>
  );
}
