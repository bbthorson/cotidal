import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PourRecord } from '@/lib/atproto/records';
import { logDrinkFeedback } from '@/lib/api-client';
import { addGuestPour, clearPick, loadPick, savePick } from '@/lib/device-store';
import { pour } from '@/lib/copy';
import { catalogSlug } from '@/lib/drinks/register';
import { recentBarNames } from '@/lib/pours/pour-history';
import { userFromProfile, type UserProfile } from '@/lib/palate/profile';
import { guestShift, neutralProfile } from '@/lib/palate/guest-palate';
import { closestDrinks } from '@/lib/drinks/search';
import { barPointFor, guestPourRecord, logOptionsFor, menuChange, type PourEntry } from '@/lib/pours/pour-entry';
import type { Side } from '@/lib/palate/compare';
import { ratingEffect } from '@/lib/palate/rating-effect';
import { buildTerrain } from '@/lib/palate/terrain';
import type { PourDraft, RateRequest } from '@/lib/pours/pour-draft';
import type { TasteRecord } from '@/lib/drinks/menu-rank';
import type { TrackStart } from '@/lib/palate/track';
import { useMenu } from '@/hooks/useMenu';
import { clearRateRequestFromUrl } from '@/hooks/useRateSheet';

/** The pour just logged, and your menu as it stood before it, to show what it changed. */
export interface LastPour {
  /** Your taste as it stood before it: from the centre, with no coordinate. */
  before: Side;
  drinkName: string;
  hedonic: number;
  menuBefore: string[];
  /** Bar name if logged at a bar (not at home). */
  bar?: string;
  /** The open bar's ranked menu before this pour, when logged at that bar. */
  barMenuBefore?: string[];
  /** True when the user rated a reorder, keeping the waiting pick active. */
  keepPick?: boolean;
  publicFeedDrink?: string;
}

export interface SubmitPourOptions {
  /** Override draft (used by inline rating on a waiting pick to carry its bar geo point). */
  draft?: PourDraft;
  /** Keep an explicitly rated reorder waiting for the next round. */
  keepPick?: boolean;
}

/**
 * Rating one pour: the quick picks, the bar, and logging it — to the
 * member's repository, or on the device for a guest — then what it moved.
 * Used by both `RatePanel` (the full form) and `WaitingPick` (inline one-tap
 * rating), so every pour goes through one path.
 */
export function useRatePour({
  request,
  isMember,
  profile,
  setProfile,
  pours,
  ratings,
  start,
  side,
  reload,
  barMenuFor,
}: {
  request: RateRequest | null;
  isMember: boolean;
  profile: UserProfile | null;
  setProfile: (profile: UserProfile) => void;
  pours: PourRecord[] | null;
  /** Everything rated, poured or remembered: what the menu is ranked by. */
  ratings: readonly TasteRecord[];
  start: TrackStart | null;
  /** Your taste now, to measure what a pour did to it. */
  side: Side | null;
  reload: () => Promise<void>;
  /** Snapshot of an open bar's ranked menu before logging a pour there. */
  barMenuFor?: (barName: string) => string[];
}) {
  const history = useMemo(() => pours ?? [], [pours]);
  const busy = useRef(false);
  const [pendingPour, setPendingPour] = useState<{ drinkName: string; rating: number } | null>(null);
  const [crosspost, setCrosspost] = useState<'failed' | 'permission-needed' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [venue, setVenue] = useState(request?.draft?.bar ?? '');
  // Kept until it is logged, then gone from state and the URL: the form
  // is replaced by the "moved" screen, and must not offer the same pour twice.
  const [draft, setDraft] = useState(request?.draft);
  const [lastPour, setLastPour] = useState<LastPour | null>(null);

  useEffect(() => {
    setVenue(request?.draft?.bar ?? '');
    setDraft(request?.draft);
    setError(null);
  }, [request]);

  const x = profile?.x ?? 0;
  const y = profile?.y ?? 0;
  const user = useMemo(() => userFromProfile(profile), [profile]);
  const { menu } = useMenu(user, profile?.vibeTags, ratings, start);

  // Quick picks: the drinks closest to where you are now. With no coordinate, none are.
  const placed = !!profile;
  const nearest = useMemo(() => (placed ? closestDrinks({ x, y }, 4).map((d) => d.name) : []), [placed, x, y]);
  const recentVenues = useMemo(() => recentBarNames(history), [history]);

  const submit = async (entry: PourEntry, opts?: SubmitPourOptions) => {
    if (busy.current) return;
    busy.current = true;
    setPendingPour({ drinkName: entry.drinkName, rating: entry.hedonic });
    setCrosspost(null);
    const activeDraft = opts?.draft ?? draft;
    const at = barPointFor(entry, activeDraft);
    setSubmitting(true);
    setError(null);
    // A first pour with no questions answered starts from the centre, where it is measured from too.
    const before: Side = side ?? { terrain: buildTerrain(neutralProfile, ratings), point: { x: 0, y: 0 }, aversions: { smoke: false, bitter: false, anise: false } };
    const menuBefore = menu.map((d) => d.name);
    const bar = !entry.isHomePour && entry.venue.trim() ? entry.venue.trim() : undefined;
    const barMenuBefore = bar && barMenuFor ? barMenuFor(bar) : undefined;
    let publicFeedDrink: string | undefined;
    try {
      if (isMember) {
        const result = await logDrinkFeedback(logOptionsFor(entry, activeDraft));
        if (!result.success || !result.profile) {
          setError(result.error || pour.failed);
          return;
        }
        setProfile(result.profile);
        publicFeedDrink = result.publicFeedDrink;
        if (result.crosspost === 'failed' || result.crosspost === 'permission-needed') setCrosspost(result.crosspost);
        await reload();
      } else {
        setProfile(guestShift(profile, entry));
        addGuestPour(
          guestPourRecord(entry, { slug: catalogSlug(entry.drinkName), at, createdAt: new Date().toISOString() })
        );
        await reload();
      }
      // A pick from the map, now rated: clear it unless "Another" keeps it for the next round.
      const existingPick = loadPick();
      if (existingPick && existingPick.drink.toLowerCase() === entry.drinkName.toLowerCase()) {
        if (opts?.keepPick) savePick({ ...existingPick, pickedAt: new Date().toISOString() });
        else clearPick();
      }
      if (draft) setDraft(undefined);
      // Rated: a reload must not offer the same pour again.
      clearRateRequestFromUrl();
      setLastPour({
        before,
        drinkName: entry.drinkName,
        hedonic: entry.hedonic,
        menuBefore,
        ...(bar ? { bar } : {}),
        ...(barMenuBefore && barMenuBefore.length > 0 ? { barMenuBefore } : {}),
        ...(opts?.keepPick ? { keepPick: true } : {}),
        ...(publicFeedDrink ? { publicFeedDrink } : {}),
      });
    } catch (err) {
      console.error(err);
      setError(pour.failed);
    } finally {
      busy.current = false;
      setPendingPour(null);
      setSubmitting(false);
    }
  };

  const reset = useCallback(() => {
    setLastPour(null);
    setError(null);
  }, []);

  // What the pour did, once the ratings it joined have been read again.
  const effect = useMemo(
    () => (lastPour && side ? ratingEffect(lastPour.before, side, lastPour.drinkName) : null),
    [lastPour, side]
  );

  return {
    /** Logged: the form gives way to what it did. */
    reveal: !!lastPour,
    lastPour,
    effect,
    menuChange: lastPour
      ? menuChange(
          lastPour.menuBefore,
          menu.map((d) => d.name),
          lastPour.drinkName
        )
      : null,
    nearest,
    recentVenues,
    venue,
    setVenue,
    draft,
    submitting,
    pendingPour,
    crosspost,
    error,
    submit,
    reset,
  };
}

export type RatePourState = ReturnType<typeof useRatePour>;
