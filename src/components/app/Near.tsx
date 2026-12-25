import { formatDistance, type OsmBar } from '@/lib/drinks/osm';
import type { Nearby } from '@/hooks/useNearby';
import { compass, explore } from '@/lib/copy';
import { Empty, SectionTitle } from './ui';
import { DrinkRow } from './DrinkRow';

/**
 * Bars near you, in the map's card, under home's drinks and among the places:
 * a list, not a street map — a bar is found
 * by name and opened as a filter on your map, not panned to. Nothing is asked
 * for until the reader taps Show bars near me, unless the browser already
 * holds their yes for this site. The point leaves the device rounded, and
 * only to OpenStreetMap (`useNearby`).
 */
export function NearList({
  nearby,
  listed = [],
  most = 8,
  onMore,
  onOpen,
}: {
  nearby: Nearby;
  /** Bars in the list above already, by name, so none is offered twice. */
  listed?: readonly string[];
  /** How many are listed, and where the rest are. */
  most?: number;
  onMore?: () => void;
  onOpen: (bar: OsmBar) => void;
}) {
  const { status, bars, locate } = nearby;
  const above = new Set(listed.map((name) => name.toLowerCase()));
  const more = bars.filter((b) => !above.has(b.name.toLowerCase()));
  // Every bar near is above: nothing more to say.
  if (status === 'ready' && bars.length > 0 && more.length === 0) return null;
  return (
    <section aria-label={explore.barsNear} className="card-section">
      <SectionTitle>{explore.barsNear}</SectionTitle>
      {status === 'ready' ? (
        bars.length === 0 ? (
          <Empty>{compass.noneNear}</Empty>
        ) : (
          <>
            <ol>
              {more.slice(0, most).map((b) => (
                <DrinkRow
                  key={b.id}
                  title={b.name}
                  figure={formatDistance(b.distance)}
                  note={b.address?.street ?? b.address?.formatted}
                  onSelect={() => onOpen(b)}
                />
              ))}
            </ol>
            {onMore && more.length > most && (
              <button type="button" onClick={onMore} className="link-go flex">
                {explore.moreBars} &rarr;
              </button>
            )}
          </>
        )
      ) : status === 'locating' ? (
        <p className="font-serif text-ui italic text-muted-foreground motion-safe:animate-pulse">{compass.locating}</p>
      ) : (
        <div className="flex flex-col items-start gap-3">
          {status === 'denied' && <p className="text-meta text-muted-foreground">{compass.denied}</p>}
          {status === 'failed' && <p className="text-meta text-destructive">{compass.failed}</p>}
          {status === 'unlocated' && <p className="text-meta text-destructive">{compass.unlocated}</p>}
          {status !== 'denied' && (
            <button type="button" onClick={locate} className="btn btn-outline px-5">
              {status === 'failed' || status === 'unlocated' ? compass.retry : compass.showNear}
            </button>
          )}
          <p className="text-meta text-muted-foreground">{compass.nearNote}</p>
        </div>
      )}
    </section>
  );
}
