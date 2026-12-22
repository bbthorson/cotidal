import { RecollectionWriteSchema, fitString, type RecollectionRecord } from '@/lib/atproto/records';
import { apiErrors, pour as pourCopy } from '@/lib/copy';
import { MAX_REMEMBERED, recollectionRecord } from './recollections';

export type BuildRecollectionsResult = { ok: true; records: RecollectionRecord[] } | { ok: false; error: string };

/**
 * A request's memories (`{ ratings: Remembered[] }`) as records, or why not.
 * Every field is unvalidated. One that does not fit its lexicon refuses the
 * whole request, before anything is written: they are written together.
 */
export function buildRecollections(body: unknown, now: Date = new Date()): BuildRecollectionsResult {
  const ratings = (body as { ratings?: unknown } | null)?.ratings;
  if (!Array.isArray(ratings) || ratings.length === 0 || ratings.length > MAX_REMEMBERED) {
    return { ok: false, error: apiErrors.invalidRequest };
  }
  const records: RecollectionRecord[] = [];
  for (const r of ratings as ({ drinkName?: unknown; hedonic?: unknown } | null)[]) {
    if (typeof r?.drinkName !== 'string' || !r.drinkName.trim()) return { ok: false, error: pourCopy.needDrink };
    const record = recollectionRecord(
      { drinkName: fitString(r.drinkName.trim(), 200, 100), hedonic: r.hedonic as number },
      now.toISOString()
    );
    const check = RecollectionWriteSchema.safeParse(record);
    if (!check.success) return { ok: false, error: apiErrors.invalidRating };
    records.push(check.data);
  }
  return { ok: true, records };
}
