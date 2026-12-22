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

/** One colour laid over the plane through a mask that reaches `reach` points from its centre. */
function Wash({ id, reach, mask, className }: { id: string; reach: number; mask: string; className: string }) {
  const area = { x: -reach, y: -reach, width: 2 * reach, height: 2 * reach };
  return (
    <>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" style={{ maskType: 'alpha' }} {...area}>
          <image href={mask} {...area} preserveAspectRatio="none" />
        </mask>
      </defs>
      <rect {...area} mask={`url(#${id})`} className={className} />
    </>
  );
}

/** Fog where your ground is a guess (`fog.ts`), over the washes and under the marks. */
export function FogLayer({ fog, id }: { fog: SampledFog; id: string }) {
  const mask = useMemo(() => alphaMask(fog.rows), [fog]);
  // To the frame: stopping at the last sample would leave a clear rim that means nothing.
  return (
    <g data-fog="">
      <Wash id={`${id}-fog`} reach={PLANE_EDGE} mask={mask} className="fill-fog" />
    </g>
  );
}

/** Your terrain: the three washes through their masks, and the contour lines. */
export function GroundLayer({ ground, id, faded }: { ground: Ground; id: string; faded: boolean }) {
  const masks = useMemo(() => groundMasks(ground.rows), [ground]);
  // Each sample is the middle of its pixel, so the image reaches half a step past the grid.
  const reach = 10 + ground.step / 2;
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
