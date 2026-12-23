import { useMemo } from 'react';
import { contourPath, groundMasks, PLANE_EDGE } from '@/lib/map/map-draw';
import type { Height } from '@/lib/palate/terrain';

/** The terrain sampled every `step` points (`sampleTerrain`). */
export interface Ground {
  step: number;
  rows: Height[][];
}

/** The contour lines drawn, in rating points: high ground, and the hollow where you rated low. */
const HIGH = [6.5, 7.5, 8.5] as const;
const HOLLOW = 4;

const square = (reach: number) => ({ x: -reach, y: -reach, width: 2 * reach, height: 2 * reach });

/** One paint laid over the plane, to its frame, through a mask that reaches `reach` points from its centre. */
function Wash({ id, reach, mask, className }: { id: string; reach: number; mask: string; className: string }) {
  const area = square(PLANE_EDGE);
  return (
    <>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" style={{ maskType: 'alpha' }} {...area}>
          <image href={mask} {...square(reach)} preserveAspectRatio="none" />
        </mask>
      </defs>
      <rect {...area} mask={`url(#${id})`} className={className} />
    </>
  );
}

/** The samples with their outermost ones repeated `by` times on every side. */
function padded<T>(rows: readonly T[][], by: number): T[][] {
  const out = <U,>(line: readonly U[]): U[] => [...Array<U>(by).fill(line[0]), ...line, ...Array<U>(by).fill(line[line.length - 1])];
  return out(rows.map(out));
}

/** Your terrain: the three washes through their masks, and the contour lines. */
export function GroundLayer({ ground, id }: { ground: Ground; id: string }) {
  // Each sample is the middle of its pixel, so the image reaches half a step past the grid. The outermost samples are
  // repeated past that, so the ground runs to the frame instead of stopping short of it in a pale rim.
  const pad = Math.ceil((PLANE_EDGE - 10) / ground.step);
  const masks = useMemo(() => groundMasks(padded(ground.rows, pad)), [ground, pad]);
  const reach = 10 + ground.step * (pad + 0.5);
  return (
    <g>
      <Wash id={`${id}-rise`} reach={reach} mask={masks.rise} className="fill-accent" />
      <Wash id={`${id}-top`} reach={reach} mask={masks.top} className="fill-secondary" />
      <Wash id={`${id}-low`} reach={reach} mask={masks.low} className="fill-primary" />
      <Contours ground={ground} />
    </g>
  );
}

export function Contours({ ground, tone = 'own' }: { ground: Ground; tone?: 'own' | 'against' }) {
  const lines = useMemo(() => {
    const rows = ground.rows.map((r) => r.map((h) => h.rating));
    return {
      hollow: contourPath(rows, ground.step, HOLLOW),
      high: HIGH.map((level) => contourPath(rows, ground.step, level)),
    };
  }, [ground]);
  if (tone === 'against') {
    return (
      <g fill="none" data-against="">
        {lines.high.map((d, i) => (
          <path key={HIGH[i]} d={d} className="stroke-primary" strokeWidth={1 + i * 0.4} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    );
  }
  return (
    <g fill="none">
      <path d={lines.hollow} className="stroke-primary" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      {lines.high.map((d, i) => (
        <path
          key={HIGH[i]}
          d={d}
          className="stroke-secondary"
          strokeWidth={0.8 + i * 0.3}
          strokeDasharray={i === HIGH.length - 1 ? undefined : '4 3'}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
