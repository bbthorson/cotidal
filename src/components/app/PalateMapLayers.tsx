import { useMemo } from 'react';
import { alphaMask, contourPath, groundMasks, PLANE_EDGE } from '@/lib/map/map-draw';
import type { SampledFog } from '@/lib/palate/fog';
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
function Wash({ id, reach, mask, className, fill }: { id: string; reach: number; mask: string; className?: string; fill?: string }) {
  const area = square(PLANE_EDGE);
  return (
    <>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" style={{ maskType: 'alpha' }} {...area}>
          <image href={mask} {...square(reach)} preserveAspectRatio="none" />
        </mask>
      </defs>
      <rect {...area} mask={`url(#${id})`} className={className} fill={fill} />
    </>
  );
}

/** The fog's strokes in one tile, in map points: broken lines, staggered so no column or edge shows. */
const FOG_TILE = { width: 5, height: 2 } as const;
const FOG_STROKES = 'M0.2 0.25h1.9 M2.9 0.25h0.8 M1.3 0.75h0.7 M2.6 0.75h2.1 M0.1 1.25h1 M1.8 1.25h1.6 M4.1 1.25h0.6 M0.8 1.75h1.9 M3.4 1.75h1.1';

/**
 * Fog where your ground is a guess (`fog.ts`), over the washes and under the
 * marks. Drawn as an engraver draws mist, in fine broken lines, and never as
 * a tint: a new map is fogged all over, where a tint reads as another colour
 * of paper than the same map has with a menu open.
 */
export function FogLayer({ fog, id }: { fog: SampledFog; id: string }) {
  const mask = useMemo(() => alphaMask(fog.rows), [fog]);
  // To the frame: stopping at the last sample would leave a clear rim that means nothing.
  return (
    <g data-fog="">
      <defs>
        <pattern id={`${id}-mist`} patternUnits="userSpaceOnUse" {...FOG_TILE}>
          <path d={FOG_STROKES} className="stroke-fog" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </pattern>
      </defs>
      <Wash id={`${id}-fog`} reach={PLANE_EDGE} mask={mask} fill={`url(#${id}-mist)`} />
    </g>
  );
}

/** The samples with their outermost ones repeated `by` times on every side. */
function padded<T>(rows: readonly T[][], by: number): T[][] {
  const out = <U,>(line: readonly U[]): U[] => [...Array<U>(by).fill(line[0]), ...line, ...Array<U>(by).fill(line[line.length - 1])];
  return out(rows.map(out));
}

/** Your terrain: the three washes through their masks, and the contour lines. */
export function GroundLayer({ ground, id, faded }: { ground: Ground; id: string; faded: boolean }) {
  // Each sample is the middle of its pixel, so the image reaches half a step past the grid. The outermost samples are
  // repeated past that, so the ground runs to the frame instead of stopping short of it in a pale rim.
  const pad = Math.ceil((PLANE_EDGE - 10) / ground.step);
  const masks = useMemo(() => groundMasks(padded(ground.rows, pad)), [ground, pad]);
  const reach = 10 + ground.step * (pad + 0.5);
  return (
    <g opacity={faded ? 0.4 : 1}>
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
