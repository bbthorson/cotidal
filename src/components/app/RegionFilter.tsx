import { drinks as copy, quadrants } from '@/lib/copy';
import { regionPath, type QuadrantId } from '@/lib/map/coordinates';
import { cn } from '@/lib/utils';

/**
 * The regions as a filter on the map: links (`/?region=<id>`), so each
 * works before the script does; with `onSelect` the card changes in place.
 * Four on one line, a small phone's included. There is no "All": the way
 * back above it is the map with no region.
 */
export function RegionFilter({ current, onSelect }: { current: QuadrantId; onSelect?: (id: QuadrantId) => void }) {
  return (
    <nav aria-label={copy.filterLabel} className="border-y border-foreground">
      <ul className="label-caps flex items-center justify-between">
        {quadrants.map((q) => (
          <li key={q.id}>
            <a
              href={regionPath(q.id)}
              aria-current={q.id === current ? 'page' : undefined}
              onClick={
                onSelect &&
                ((ev) => {
                  ev.preventDefault();
                  onSelect(q.id);
                })
              }
              className={cn(
                'flex min-h-11 items-center whitespace-nowrap',
                q.id === current ? 'font-bold text-foreground' : 'transition-colors hover:text-foreground hover:underline hover:underline-offset-4'
              )}
            >
              {q.name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
