import type { PourRecord } from '@/lib/atproto/records';
import { mapPage } from '@/lib/copy';
import { logTotals } from '@/lib/pours/pour-history';
import { distanceRun, type TrackPoint } from '@/lib/palate/track';

export interface PourStat {
  label: string;
  value: string;
}

/**
 * Pure view model for the Your pours summary readout (Pours, Bars, Moved in all,
 * Since). Shared by both `/` (`useExplore`) and `/p/<handle>` (`public-map.server.ts`).
 */
export function buildPourStats(
  pours: readonly PourRecord[],
  track: readonly TrackPoint[] | null,
  locale?: string
): PourStat[] {
  const totals = logTotals([...pours]);
  if (totals.pours === 0) return [];
  return [
    { label: mapPage.stats.pours, value: String(totals.pours) },
    { label: mapPage.stats.bars, value: String(totals.bars) },
    ...(track && track.length > 1 ? [{ label: mapPage.stats.moved, value: String(distanceRun([...track])) }] : []),
    ...(totals.first
      ? [
          {
            label: mapPage.stats.since,
            value: new Date(totals.first.createdAt).toLocaleDateString(locale, { month: 'short', year: 'numeric' }),
          },
        ]
      : []),
  ];
}
