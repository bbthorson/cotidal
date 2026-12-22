import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { mapPage } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import { ratedDrinkName } from '@/lib/palate/ratings';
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

/** One drink rated from memory, as Your pours lists it. */
export interface RecollectionRow {
  key: string;
  title: string;
  href?: string;
  hedonic: number;
}

/** The drinks rated from memory, titled and linked as the log's are, in the order given. */
export function recollectionRows(recollections: readonly RecollectionRecord[], register: Register): RecollectionRow[] {
  return recollections.map((r) => {
    const name = ratedDrinkName(r);
    const slug = register[name]?.slug;
    return { key: name, title: titleOf(register, name), ...(slug ? { href: `/drinks/${slug}` } : {}), hedonic: r.rating.hedonic };
  });
}
