import { useCallback, useEffect, useRef, useState } from 'react';
import { nextQuestion, publishElicitation } from '@/lib/api-client';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import { saveProfile } from '@/lib/device-store';
import type { UserProfile } from '@/lib/palate/profile';
import type { GivenAnswer, QuestionStep } from '@/lib/palate/question-step';

/**
 * How long the chosen plate holds its letterpress offset before the next
 * question replaces it. Long enough to see the choice land; short enough
 * that the quiz still feels like it advances on its own.
 */
const ADVANCE_MS = 450;

/** A step on screen, and the answers that led to it. */
interface Asked {
  step: QuestionStep;
  answers: readonly GivenAnswer[];
}

/**
 * The questions, one step at a time. The server picks and scores them
 * (`POST /api/questions`); this holds the answers and what a tap does. While
 * a question is up, what follows each of its options is already being
 * fetched, so a tap rarely waits, and a question read before the signal went
 * can still be answered. When the next one doesn't come, the answer is held
 * and can be sent again (`stalled`, `retry`).
 */
export function useDiscoveryQuiz(first: QuestionStep, onComplete: (profile: UserProfile, answers: ElicitationRecord | null) => void, member: boolean) {
  const [asked, setAsked] = useState<readonly Asked[]>([{ step: first, answers: [] }]);
  const [pending, setPending] = useState<readonly GivenAnswer[] | null>(null);
  const [stalled, setStalled] = useState(false);
  const steps = useRef(new Map<string, Promise<QuestionStep | null>>());
  /** Which advance is under way: leaving or starting again abandons it. */
  const run = useRef(0);
  const { step, answers } = asked[asked.length - 1];

  const stepAfter = useCallback((given: readonly GivenAnswer[]) => {
    const key = JSON.stringify(given);
    const known = steps.current.get(key);
    if (known) return known;
    const asking = nextQuestion(given).then((next) => {
      // A failure is not an answer: the next ask tries again.
      if (!next) steps.current.delete(key);
      return next;
    });
    steps.current.set(key, asking);
    return asking;
  }, []);

  useEffect(() => {
    const { question } = step;
    question?.options.forEach((_, option) => void stepAfter([...answers, { questionId: question.id, option }]));
  }, [step, answers, stepAfter]);

  useEffect(() => () => void run.current++, []);

  const finish = useCallback(({ profile, answers: record }: NonNullable<QuestionStep['result']>) => {
    // The quiz is finished now, not when its last step was fetched.
    const kept = record && { ...record, createdAt: new Date().toISOString() };
    // Account quiz recovery is separate from guest migration: a failed
    // member write must never become a draft for another account.
    if (!member) {
      saveProfile(profile);
      if (kept) void publishElicitation(kept);
    }
    onComplete(profile, kept);
  }, [onComplete, member]);

  const advance = useCallback(async (given: readonly GivenAnswer[]) => {
    const mine = ++run.current;
    setPending(given);
    setStalled(false);
    const [next] = await Promise.all([stepAfter(given), new Promise((resolve) => setTimeout(resolve, ADVANCE_MS))]);
    if (run.current !== mine) return;
    if (!next) {
      setStalled(true);
      return;
    }
    setAsked((prev) => [...prev, { step: next, answers: given }]);
    setPending(null);
    if (next.result) finish(next.result);
  }, [stepAfter, finish]);

  const handleAnswer = useCallback((option: number) => {
    if (pending || !step.question) return;
    void advance([...answers, { questionId: step.question.id, option }]);
  }, [pending, step, answers, advance]);

  const retry = useCallback(() => {
    if (pending && stalled) void advance(pending);
  }, [pending, stalled, advance]);

  const handleBack = useCallback(() => {
    if (!pending) setAsked((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, [pending]);

  const resetQuiz = useCallback(() => {
    run.current++;
    setAsked([{ step: first, answers: [] }]);
    setPending(null);
    setStalled(false);
  }, [first]);

  return {
    step,
    isNavigating: pending !== null,
    stalled,
    /** An answer has been given, whether or not the next question is here. */
    answered: pending !== null || answers.length > 0,
    canGoBack: asked.length > 1,
    handleAnswer,
    retry,
    handleBack,
    resetQuiz,
  };
}
