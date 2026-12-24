import { matchDrink } from '@/lib/drinks/search';
import {
  createInitialPalateState,
  applyPour,
  aversionsAfterPour,
  vibeTagsAfterPour,
  projectTo2D,
  fromDynamicRecord,
  toDynamicRecord,
  type PalateState,
} from '@/lib/palate/palate-state';
import { loadGuestPours, loadGuestState, loadLastQuiz, saveGuestState } from '@/lib/device-store';
import { withoutPours } from '@/lib/palate/without-pours';
import { withAnswers } from '@/lib/palate/with-answers';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { Palate, PourRecord } from '@/lib/atproto/records';
import { tolerancesFromDynamic, type UserProfile } from '@/lib/palate/profile';
import type { PourEntry } from '@/lib/pours/pour-entry';

/** A coordinate at the origin, for someone who would rather try a pour first. */
export const neutralProfile: UserProfile = {
  x: 0,
  y: 0,
  dislikesSmoke: false,
  dislikesBitter: false,
  dislikesAnise: false,
  vibeTags: {},
};

/**
 * A guest's model state, kept on this device so steps shrink as pours
 * accumulate. It is only trusted while it still sits at the profile's
 * coordinate; retaking the quiz moves the profile and starts it afresh.
 */
function guestPrior(profile: UserProfile | null) {
  const x = profile?.x ?? 0;
  const y = profile?.y ?? 0;
  const saved = loadGuestState();
  if (saved) {
    try {
      const state = fromDynamicRecord(saved);
      const at = projectTo2D(state);
      if (at.x === x && at.y === y) return state;
    } catch {
      // Unreadable: start fresh.
    }
  }
  return createInitialPalateState({
    x,
    y,
    dislikesBitter: profile?.dislikesBitter ?? false,
    dislikesSmoke: profile?.dislikesSmoke ?? false,
    dislikesAnise: profile?.dislikesAnise ?? false,
    variance: profile?.variance,
  });
}

/**
 * A guest's pour moves the coordinate on this device only, by the same
 * applyPour rules the server applies.
 */
export function guestShift(profile: UserProfile | null, entry: PourEntry): UserProfile {
  const drink = matchDrink(entry.drinkName) ?? undefined;
  const next = applyPour(guestPrior(profile), drink, { hedonic: entry.hedonic, cata: entry.cata }, entry.deviations);
  const aversions = aversionsAfterPour(
    {
      smoke: profile?.dislikesSmoke ?? false,
      bitter: profile?.dislikesBitter ?? false,
      anise: profile?.dislikesAnise ?? false,
    },
    entry.deviations
  );

  return keepOnDevice(next, aversions, vibeTagsAfterPour(profile?.vibeTags ?? {}, drink, entry.hedonic));
}

/**
 * The same taste with one of this device's pours taken out of it, or all of
 * them; null when the coordinate stays where it is (`withoutPours`). The
 * pours themselves are the caller's to remove.
 */
export function guestWithout(profile: UserProfile, removed: PourRecord | 'all'): UserProfile | null {
  const pours = loadGuestPours();
  const after =
    withoutPours(
      movedFrom(profile),
      loadLastQuiz(),
      pours,
      removed === 'all' ? pours : pours.filter((p) => p.createdAt === removed.createdAt),
      'device'
    );
  return after ? keepOnDevice(after.state, after.aversions, after.vibeTags) : null;
}

/** A profile as `withoutPours` and `withAnswers` read it. */
export const movedFrom = (profile: UserProfile) => ({
  x: profile.x,
  y: profile.y,
  aversions: { smoke: profile.dislikesSmoke, bitter: profile.dislikesBitter, anise: profile.dislikesAnise },
  vibeTags: profile.vibeTags,
});

/** The same taste with more questions answered (`withAnswers`), its state kept on this device. */
export function guestWithAnswers(profile: UserProfile, quiz: ElicitationRecord, before: ElicitationRecord | null): UserProfile {
  const after = withAnswers(movedFrom(profile), quiz, before, loadGuestPours(), 'device');
  return keepOnDevice(after.state, after.aversions, after.vibeTags);
}

/** The model's state, kept on this device, and the profile it amounts to. */
function keepOnDevice(state: PalateState, aversions: Palate['aversions'], vibeTags: Record<string, number>): UserProfile {
  const coords = projectTo2D(state);
  // Stored at the rounded coordinate so guestPrior recognises it next time.
  // If it is not kept, the coordinate still moves; only the shrinking step is lost.
  const record = toDynamicRecord(state);
  record.latentVector[0] = coords.x;
  record.latentVector[1] = coords.y;
  saveGuestState(record);
  return {
    x: coords.x,
    y: coords.y,
    dislikesSmoke: aversions.smoke,
    dislikesBitter: aversions.bitter,
    dislikesAnise: aversions.anise,
    vibeTags,
    tolerances: tolerancesFromDynamic(record),
  };
}
