import type { UserProfile } from '@/lib/palate/profile';
import { PALATE_COLLECTION, type Palate } from '../atproto/records';
import { createInitialPalateState, toDynamicRecord } from './palate-state';

/**
 * The palate record for a coordinate the questions produced. A palate
 * published from the quiz starts the filter over from that coordinate: it
 * used to keep the account's previous filter state, so after a retake the
 * dot sat in the new place and the next pour pulled it back toward the old
 * one. Only `createdAt` carries over; pours already logged stay in the ledger.
 */
export function derivePalateRecord(profile: UserProfile, existing?: Palate | null): Palate {
  const now = new Date().toISOString();

  const dynamicState = toDynamicRecord(
    createInitialPalateState({
      x: profile.x,
      y: profile.y,
      dislikesBitter: profile.dislikesBitter,
      dislikesSmoke: profile.dislikesSmoke,
      dislikesAnise: profile.dislikesAnise,
      variance: profile.variance,
    })
  );

  return {
    $type: PALATE_COLLECTION,
    mapCoordinates: {
      x: profile.x,
      y: profile.y,
    },
    dynamicState,
    aversions: {
      smoke: profile.dislikesSmoke,
      bitter: profile.dislikesBitter,
      anise: profile.dislikesAnise,
    },
    vibeTags: profile.vibeTags,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}
