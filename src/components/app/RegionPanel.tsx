import { useMemo } from 'react';
import type { Drink } from '@/lib/drinks/data';
import { chart, compare as compareCopy, explore, quadrants, regionPage } from '@/lib/copy';
import { formatCoordinate } from '@/lib/map/coordinates';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { Register } from '@/lib/drinks/register';
import { usePrerendered } from '@/hooks/usePrerendered';
import { regionEntryPath, type RegionEntryData } from '@/lib/map/region-entry';
import { questionsHref } from '@/lib/site-nav';
import type { Side } from '@/lib/palate/compare';
import { buildRegionView } from '@/lib/views/region-view';
import { CardScreen } from './CardScreen';
import { Comparison, NoComparison } from './Comparison';
import { DrinkRow } from './DrinkRow';
import { RegionEntry } from './RegionEntry';
import { RegionFilter } from './RegionFilter';
import { SectionTitle } from './ui';

export interface RegionPanelProps {
  regionId: QuadrantId;
  drinks: Drink[];
  register: Register;
  name: (drinkName: string) => string;
  initialRegion: { id: QuadrantId; entry: RegionEntryData } | null;
  onOpenRegion: (id: QuadrantId | null) => void;
  onChooseDrink: (drinkName: string) => void;
  cold: boolean;
  side: Side | null;
  onQuiz: () => void;
}

/**
 * A region, opened in the card (`?region=`): a filter on the map, which
 * washes the region and names its drinks. The card says where it sits on your
 * map, then lists them — each opens in the card and comes back here — then
 * the region's write-up (docs/design-system.md, One order).
 */
export function RegionPanel({
  regionId,
  drinks,
  register,
  name,
  initialRegion,
  onOpenRegion,
  onChooseDrink,
  cold,
  side,
  onQuiz,
}: RegionPanelProps) {
  const region = quadrants.find((q) => q.id === regionId)!;
  const entry = usePrerendered(regionEntryPath(region.id), initialRegion && { path: regionEntryPath(initialRegion.id), data: initialRegion.entry });
  const { comparison } = useMemo(() => buildRegionView({ regionId, side }), [regionId, side]);
  return (
    <CardScreen
      back={{ label: explore.backToStart, onBack: () => onOpenRegion(null) }}
      title={region.name}
      line={region.gloss}
      action={
        cold && (
          <a
            href={questionsHref}
            onClick={(ev) => {
              ev.preventDefault();
              onQuiz();
            }}
            className="btn btn-primary w-full"
          >
            {chart.findYours}
          </a>
        )
      }
    >
      <RegionFilter current={region.id} onSelect={onOpenRegion} />
      {cold || !comparison ? (
        <NoComparison>{chart.coldDrinkPrompt}</NoComparison>
      ) : (
        <Comparison comparison={comparison} whose={compareCopy.yours} who={compareCopy.you} name={name} />
      )}
      <section data-testid="region-drinks" className="card-section">
        <SectionTitle>{regionPage.drinksLabel}</SectionTitle>
        <ul>
          {drinks.map((d) => (
            <DrinkRow
              key={d.name}
              title={name(d.name)}
              figure={formatCoordinate(d.x, d.y)}
              note={register[d.name]?.build}
              onSelect={() => onChooseDrink(d.name)}
            />
          ))}
        </ul>
        <p className="mt-3 font-serif text-ui italic leading-relaxed text-muted-foreground">{regionPage.placedNote}</p>
      </section>
      {entry?.id === region.id && <RegionEntry entry={entry} />}
    </CardScreen>
  );
}
