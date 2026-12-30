import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { UserProfile } from '@/lib/palate/profile';
import type { GivenAnswer, QuestionStep } from '@/lib/palate/question-step';
import { ADVANCE_MS, useQuestionSteps, type Asked } from './useQuestionSteps';

/** What the page brings of it: the first question. */
export interface GuessArrival {
  first: QuestionStep;
  /** The address asks for it (`?guess=1`); otherwise it waits for a tap. */
  open: boolean;
}

/** Keeps where the answers landed: `place` (`useMemberData`). */
type Land = (profile: UserProfile, answers: ElicitationRecord | null) => void;

/**
 * The two questions asked over an open menu, for someone with no coordinate:
 * enough for a first guess at it (`GUESS_QUESTIONS`). The menu waits for both,
 * so neither answer is about a drink, and the last one's answers are kept
 * as any are, so more questions later go on from them. They are not steps in the
 * browser's history: Back leaves what was opened, and the way to the question
 * before is on the card.
 */
export function useFirstGuess(arrival: GuessArrival | null) {
  const [steps, setSteps] = useState<readonly Asked[]>(arrival ? [{ step: arrival.first, answers: [] }] : []);
  const [open, setOpen] = useState(arrival?.open ?? false);
  const [pending, setPending] = useState<readonly GivenAnswer[] | null>(null);
  const [stalled, setStalled] = useState(false);
  /** The answers came in on this page, just now. */
  const [landed, setLanded] = useState(false);
  const up = open ? (steps.at(-1) ?? null) : null;
  const stepAfter = useQuestionSteps(up, 0, true);

  /** Which advance is under way: closing abandons it. */
  const run = useRef(0);
  useEffect(() => () => void run.current++, []);

  const advance = async (given: readonly GivenAnswer[], hold: number, land: Land) => {
    const mine = ++run.current;
    setPending(given);
    setStalled(false);
    const [next] = await Promise.all([stepAfter(given), new Promise((resolve) => setTimeout(resolve, hold))]);
    if (run.current !== mine) return;
    if (!next) {
      setStalled(true);
      return;
    }
    setPending(null);
    if (next.question) {
      setSteps((prev) => [...prev, { step: next, answers: given }]);
    } else if (next.result) {
      setOpen(false);
      setSteps((prev) => prev.slice(0, 1));
      setLanded(true);
      const { profile, answers } = next.result;
      // They are finished now, not when their last step was fetched.
      land(profile, answers && { ...answers, createdAt: new Date().toISOString() });
    }
  };

  const close = useCallback(() => {
    run.current++;
    setOpen(false);
    setPending(null);
    setStalled(false);
    setSteps((prev) => prev.slice(0, 1));
  }, []);

  return {
    step: up?.step ?? null,
    isNavigating: pending !== null,
    /** The option just chosen, held until what follows it is here. */
    picked: pending?.at(-1)?.option ?? null,
    stalled,
    landed,
    start: () => setOpen(true),
    close,
    answer: (option: number, land: Land) => {
      if (!pending && up?.step.question) void advance([...up.answers, { questionId: up.step.question.id, option }], ADVANCE_MS, land);
    },
    retry: (land: Land) => {
      if (pending && stalled) void advance(pending, 0, land);
    },
    back: steps.length > 1 && !pending ? () => setSteps((prev) => prev.slice(0, -1)) : null,
  };
}
