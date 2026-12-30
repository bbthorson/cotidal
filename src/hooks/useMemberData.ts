import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import type { UserProfile } from '@/lib/palate/profile';
import { flushPendingElicitation, getConnectedPours, getMemberSnapshot, logDrinkFeedback, publishElicitation, publishPalate, saveRecollections, type AccountReadIssue } from '@/lib/api-client';
import { guestWithout } from '@/lib/palate/guest-palate';
import { aversionsFrom, type ResetIntent } from '@/lib/palate/reset';
import { ratedDrinkName } from '@/lib/palate/ratings';
import { clearGuestPours, clearGuestRecollections, clearLastQuiz, clearProfile, forgetDevice, loadGuestPours, loadGuestRecollections, loadLastQuiz, loadPendingAccountQuiz, loadProfile, removeGuestPour, saveGuestRecollections, saveProfile, syncCoordinateMark, type PendingAccountQuiz } from '@/lib/device-store';
import { pourRecordToLogOptions } from '@/lib/pours/pour-entry';
import { recollectionRecord, rememberedFrom, withRecollections, type Remembered } from '@/lib/pours/recollections';
import { quizStart, type TrackStart } from '@/lib/palate/track';
import { useAccountQuizSave } from './useAccountQuizSave';

/**
 * A drinker's coordinate, pours, recollections, and latest quiz start, from wherever they
 * live: the device for a guest, or one `GET /api/me` bootstrap for a member
 * (keeping the coordinate mirrored on the device).
 *
 * The first render is the server's — no coordinate — because the server
 * cannot see the device. Reading localStorage in `useLayoutEffect` avoids a
 * hydration mismatch (#418) while painting before the first frame.
 *
 * A member's first visit also settles what a guest did before signing in:
 * pending quiz answers are flushed, a guest coordinate is written to the
 * account unless the account already has one (which wins), and any guest
 * pours, and drinks rated from memory, are imported when the account has none
 * of that kind yet. What the account already has its own of is dropped here:
 * left waiting, it would come back once the account's was cleared.
 */
export function useMemberData(did: string | null) {
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  /** Whether we know yet if there is a coordinate: the device has been read, and for a member with none there, the account. */
  const [read, setRead] = useState(false);
  const [pours, setPours] = useState<PourRecord[] | null>(null);
  const [recollections, setRecollections] = useState<RecollectionRecord[]>([]);
  const [deviceQuiz, setDeviceQuiz] = useState<ElicitationRecord | null>(null);
  const [accountQuiz, setAccountQuiz] = useState<ElicitationRecord | null>(null);
  const quizWrites = useRef(0);
  const [accountIssue, setAccountIssue] = useState<AccountReadIssue | null>(null);
  const [retryRead, setRetryRead] = useState(0);
  const retryAccountRead = useCallback(() => setRetryRead((n) => n + 1), []);
  const quizSaved = useCallback((quiz: PendingAccountQuiz) => {
    quizWrites.current++;
    setAccountQuiz(quiz.answers);
    setProfileState(quiz.profile);
    saveProfile(quiz.profile, did);
  }, [did]);
  const quizSave = useAccountQuizSave(did, quizSaved);

  useLayoutEffect(() => {
    const kept = loadProfile(did);
    setProfileState(kept);
    setRead(!did || !!kept);
    syncCoordinateMark(did);
  }, [did]);

  useEffect(() => {
    setDeviceQuiz(loadLastQuiz());
    if (!did) {
      setAccountIssue(null);
      setPours(loadGuestPours());
      setRecollections(loadGuestRecollections());
      return;
    }

    let cancelled = false;
    const version = quizWrites.current;
    const recoveringQuiz = loadPendingAccountQuiz(did);
    void getMemberSnapshot(50).then(async (snapshot) => {
      if (cancelled) return;
      if (!('pours' in snapshot)) {
        setAccountIssue(snapshot.status);
        setRead(true);
        return;
      }
      setAccountIssue(null);
      // An unreadable account must never be treated as an empty account that
      // needs the browser's guest records migrated into it.
      if (!recoveringQuiz) void flushPendingElicitation();
      if (quizWrites.current === version) {
        setAccountQuiz(snapshot.quiz);
        if (snapshot.profile) {
          setProfileState(snapshot.profile);
          clearProfile();
          saveProfile(snapshot.profile, did);
        } else if (!recoveringQuiz) {
          const guest = loadProfile();
          if (guest) {
            const { success } = await publishPalate(guest, did);
            if (success === true) {
              clearProfile();
              saveProfile(guest, did);
            }
            if (!cancelled && quizWrites.current === version) setProfileState(guest);
          } else {
            // The account's was cleared, here or elsewhere: this device's copy of it goes too.
            clearProfile(did);
            clearLastQuiz();
            setProfileState(null);
            setDeviceQuiz(null);
          }
        }
      }
      if (cancelled) return;
      setRead(true);

      // The same for drinks rated from memory: one commit, so all of them come over or none do.
      const guestMemories = !recoveringQuiz && snapshot.recollections.length === 0 ? loadGuestRecollections() : [];
      if (guestMemories.length > 0) {
        const res = await saveRecollections(guestMemories.map(rememberedFrom));
        if ('recollections' in res) clearGuestRecollections();
        // Not saved: still shown, and tried again on the next visit.
        if (!cancelled) setRecollections('recollections' in res ? res.recollections : guestMemories);
      } else {
        if (snapshot.recollections.length > 0) clearGuestRecollections();
        setRecollections(snapshot.recollections);
      }

      // If the account has no pours yet, migrate any guest pours waiting on this device (oldest first).
      const guestPours = !recoveringQuiz && snapshot.pours.length === 0 ? loadGuestPours() : [];
      if (guestPours.length > 0) {
        let latestProfile: UserProfile | null = null;
        let allOk = true;
        for (const p of [...guestPours].reverse()) {
          if (cancelled) return;
          const res = await logDrinkFeedback(pourRecordToLogOptions(p));
          if (res.success && res.profile) latestProfile = res.profile;
          else allOk = false;
        }
        if (allOk) clearGuestPours();
        if (!cancelled) {
          if (latestProfile) {
            setProfileState(latestProfile);
            saveProfile(latestProfile, did);
          }
          const ledger = await getConnectedPours(50);
          if (!cancelled) {
            if ('pours' in ledger) setPours(ledger.pours);
            else setAccountIssue(ledger.status);
          }
        }
        return;
      }

      if (snapshot.pours.length > 0) clearGuestPours();
      setPours(snapshot.pours);
    });

    return () => {
      cancelled = true;
    };
  }, [did, retryRead]);

  /** A new coordinate (after a pour or quiz): shown now, and kept on this device. */
  const setProfile = useCallback((next: UserProfile) => {
    setProfileState(next);
    saveProfile(next, did);
    // If a quiz just finished on this device, pick up its saved elicitation record too.
    setDeviceQuiz(loadLastQuiz());
  }, [did]);

  /**
   * Keep where a first visit's answers put you, and the answers: in the account,
   * or on this device. Account quiz recovery is separate from guest migration: a
   * failed member write must never become a draft for another account.
   */
  const { submit } = quizSave;
  const place = useCallback((placed: UserProfile, answers: ElicitationRecord | null) => {
    if (did) {
      if (answers) submit(placed, answers);
      return;
    }
    // The answers first: `setProfile` picks them up from the device.
    if (answers) void publishElicitation(answers);
    setProfile(placed);
  }, [did, submit, setProfile]);

  /** Forget this device's coordinate, to start over (`?startover=1`). */
  const forgetProfile = useCallback(() => {
    clearProfile(did);
    setProfileState(null);
  }, [did]);

  const reload = useCallback(async () => {
    if (!did) {
      setPours(loadGuestPours());
      return;
    }
    const ledger = await getConnectedPours(50);
    if ('pours' in ledger) setPours(ledger.pours);
    else setAccountIssue(ledger.status);
  }, [did]);

  /** Take a guest's pour off this device, and what it did to the taste with it. Answers whether the coordinate could be put back. */
  const removePour = useCallback((pour: PourRecord): boolean => {
    const next = profile && guestWithout(profile, pour);
    if (next) setProfile(next);
    removeGuestPour(pour);
    setPours(loadGuestPours());
    return !!next;
  }, [profile, setProfile]);

  /** Take what a guest rated from memory off this device: one drink, by its name on the map, or all of them. */
  const forgetDrink = useCallback((drink: string | null) => {
    const left = drink === null ? [] : loadGuestRecollections().filter((r) => ratedDrinkName(r) !== drink);
    saveGuestRecollections(left);
    setRecollections(left);
  }, []);

  /** Change or clear a guest's taste, as `/reset` does an account's. Answers whether the coordinate went where it should. */
  const resetGuest = useCallback((intent: ResetIntent, form: FormData): boolean => {
    if (intent === 'everything') {
      forgetDevice();
      window.location.assign('/');
      return true;
    }
    if (intent === 'memory') forgetDrink(null);
    if (intent === 'avoid' && profile) {
      const { smoke, bitter, anise } = aversionsFrom(form);
      setProfile({ ...profile, dislikesSmoke: smoke, dislikesBitter: bitter, dislikesAnise: anise });
    }
    if (intent !== 'pours') return true;
    const next = profile && guestWithout(profile, 'all');
    if (next) setProfile(next);
    clearGuestPours();
    setPours([]);
    return !!next;
  }, [profile, setProfile, forgetDrink]);

  /** Keep drinks rated from memory, in the account or on the device; answers what went wrong, or null. */
  const remember = useCallback(async (ratings: readonly Remembered[]): Promise<string | null> => {
    if (did) {
      const res = await saveRecollections(ratings);
      if ('error' in res) return res.error;
      setRecollections((kept) => withRecollections(kept, res.recollections));
      return null;
    }
    const now = new Date().toISOString();
    const next = withRecollections(loadGuestRecollections(), ratings.map((r) => recollectionRecord(r, now)));
    saveGuestRecollections(next);
    setRecollections(next);
    return null;
  }, [did]);

  const quiz = quizSave.pending?.answers ?? accountQuiz ?? deviceQuiz;
  const start: TrackStart | null = useMemo(() => (quiz ? quizStart(quiz) : null), [quiz]);

  return { profile: quizSave.pending?.profile ?? profile, read, setProfile, place, forgetProfile, pours, recollections, remember, removePour, forgetDrink, resetGuest, quiz, start, reload, quizSave, accountIssue, retryAccountRead };
}
