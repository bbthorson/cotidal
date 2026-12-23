import type { ElicitationRecord } from '../atproto/elicitation-record';
import type { Palate, PourRecord } from '../atproto/records';
import { toDynamicRecord } from '../palate/palate-state';
import { withoutPours } from '../palate/without-pours';

/** The palate with some of its pours taken out of it, or null when it stays as it is (`withoutPours`). */
export function palateWithout(prior: Palate | null, quiz: ElicitationRecord | null, pours: readonly PourRecord[], removed: readonly PourRecord[]): Palate | null {
  const after = prior && withoutPours({ ...prior.mapCoordinates, aversions: prior.aversions, vibeTags: prior.vibeTags }, quiz, pours, removed, 'record');
  return after
    ? {
        ...prior,
        mapCoordinates: after.at,
        dynamicState: toDynamicRecord(after.state),
        aversions: after.aversions,
        vibeTags: after.vibeTags,
        updatedAt: new Date().toISOString(),
      }
    : null;
}
