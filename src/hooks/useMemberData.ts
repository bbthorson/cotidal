import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import type { UserProfile } from '@/lib/palate/profile';
import { flushPendingElicitation, getConnectedPours, getMemberSnapshot, logDrinkFeedback, publishPalate, saveRecollections, type AccountReadIssue } from '@/lib/api-client';
import { guestWithout } from '@/lib/palate/guest-palate';
import { clearGuestPours, clearGuestRecollections, clearProfile, loadGuestPours, loadGuestRecollections, loadLastQuiz, loadPendingAccountQuiz, loadProfile, removeGuestPour, saveGuestRecollections, saveProfile, syncCoordinateMark, type PendingAccountQuiz } from '@/lib/device-store';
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
 * of that kind yet.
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
          saveProfile(snapshot.profile, did);
        } else if (!recoveringQuiz) {
          const guest = loadProfile();
          if (guest) {
            await publishPalate(guest, did);
            if (!cancelled && quizWrites.current === version) setProfileState(guest);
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
      } else setRecollections(snapshot.recollections);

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

  const start: TrackStart | null = useMemo(() => {
    const quiz = quizSave.pending?.answers ?? accountQuiz ?? deviceQuiz;
    return quiz ? quizStart(quiz) : null;
  }, [accountQuiz, deviceQuiz, quizSave.pending]);

  return { profile: quizSave.pending?.profile ?? profile, read, setProfile, forgetProfile, pours, recollections, remember, removePour, start, reload, quizSave, accountIssue, retryAccountRead };
}
