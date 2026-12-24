import { useCallback, useEffect, useRef, useState } from 'react';
import { TID } from '@atproto/common-web';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { UserProfile } from '@/lib/palate/profile';
import { postElicitation, publishPalate } from '@/lib/api-client';
import { clearPendingAccountQuiz, keepPendingAccountQuiz, loadPendingAccountQuiz, type PendingAccountQuiz } from '@/lib/device-store';

interface Pending {
  did: string;
  quiz: PendingAccountQuiz;
  kept: boolean;
}

export function useAccountQuizSave(did: string | null, onSaved: (quiz: PendingAccountQuiz) => void) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [savingFor, setSavingFor] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [savedFor, setSavedFor] = useState<string | null>(null);

  useEffect(() => {
    const quiz = did ? loadPendingAccountQuiz(did) : null;
    setPending(did && quiz ? { did, quiz, kept: true } : null);
  }, [did]);

  const run = useCallback(async (quiz: PendingAccountQuiz) => {
    if (!did || inFlight.current) return;
    const account = did;
    inFlight.current = true;
    setSavedFor(null);
    setSavingFor(did);
    function remember(next: PendingAccountQuiz, initial = false) {
      const stored = keepPendingAccountQuiz(account, next);
      setPending({ did: account, quiz: next, kept: stored || (!initial && loadPendingAccountQuiz(account)?.id === next.id) });
    }
    remember(quiz, true);
    try {
      let next = quiz;
      if (!next.palateSaved) {
        const result = await publishPalate(next.profile, did);
        if (result.success === true) {
          next = { ...next, palateSaved: true };
          remember(next);
        }
      }
      if (!next.answersSaved && await postElicitation(next.answers, { did, id: next.id, more: next.more })) {
        next = { ...next, answersSaved: true };
        remember(next);
      }
      if (next.palateSaved && next.answersSaved) {
        onSaved(next);
        clearPendingAccountQuiz(did, next.id);
        setPending(null);
        setSavedFor(did);
      }
    } finally {
      inFlight.current = false;
      setSavingFor(null);
    }
  }, [did, onSaved]);

  const submit = useCallback((profile: UserProfile, answers: ElicitationRecord, more = false) => {
    void run({ id: TID.nextStr(), profile, answers, ...(more ? { more } : {}), palateSaved: more, answersSaved: false });
  }, [run]);
  const current = pending?.did === did ? pending : null;
  const retry = useCallback(() => {
    if (current) void run(current.quiz);
  }, [current, run]);
  return { pending: current?.quiz ?? null, kept: current?.kept ?? false, saving: !!did && savingFor === did, saved: !!did && savedFor === did, submit, retry };
}
