import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { nextQuestion } from '@/lib/api-client';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import type { UserProfile } from '@/lib/palate/profile';
import type { GivenAnswer, QuestionStep } from '@/lib/palate/question-step';

/**
 * How long the chosen plate holds its letterpress offset before the next
 * question replaces it. Long enough to see the choice land; short enough
 * that the quiz still feels like it advances on its own.
 */
const ADVANCE_MS = 450;

/** Which question the browser's history is at: 0 is the first. */
const stepNow = (): number => (window.history.state as { question?: number } | null)?.question ?? 0;

/** Go back so many steps, and wait until the browser is there. */
const rewind = (steps: number) =>
  steps > 0
    ? new Promise<void>((resolve) => {
        window.addEventListener('popstate', () => resolve(), { once: true });
        // A browser that never says so doesn't hold up the landing.
        setTimeout(resolve, 1000);
        window.history.go(-steps);
      })
    : Promise.resolve();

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
export function useDiscoveryQuiz({
  first,
  earlier,
  onLanded,
}: {
  /** What it opens on, when the page brought it; without it, it is asked for. */
  first: QuestionStep | null;
  /** Answers from earlier visits, which these add to: none on a first visit. Read once. */
  earlier: readonly GivenAnswer[];
  /** The answers are in: where they put you, and the record that holds them all. */
  onLanded: (profile: UserProfile, answers: ElicitationRecord | null) => void;
}) {
  const [before] = useState(earlier);
  const [asked, setAsked] = useState<readonly Asked[]>(first ? [{ step: first, answers: before }] : []);
  const [pending, setPending] = useState<readonly GivenAnswer[] | null>(null);
  const [stalled, setStalled] = useState(false);
  const steps = useRef(new Map<string, Promise<QuestionStep | null>>());
  /** Which advance is under way: leaving abandons it. */
  const run = useRef(0);
  /** Going back over the steps ourselves, which changes no question. */
  const rewinding = useRef(false);
  /** Which question is up. Those after it are kept, for the browser's Forward. */
  const [at, setAt] = useState(0);
  const { step, answers } = asked[at] ?? { step: null, answers: before };

  const stepAfter = useCallback((given: readonly GivenAnswer[]) => {
    const key = JSON.stringify(given);
    const known = steps.current.get(key);
    if (known) return known;
    const asking = nextQuestion(given, before.length).then((next) => {
      // A failure is not an answer: the next ask tries again.
      if (!next) steps.current.delete(key);
      return next;
    });
    steps.current.set(key, asking);
    return asking;
  }, [before]);

  useEffect(() => {
    step?.question?.options.forEach((_, option) => void stepAfter([...answers, { questionId: step.question!.id, option }]));
  }, [step, answers, stepAfter]);

  const land = useCallback(async ({ profile, answers: record }: NonNullable<QuestionStep['result']>) => {
    run.current++;
    // The questions are done with: Back from where they landed leaves them, and answers none twice.
    rewinding.current = true;
    await rewind(stepNow());
    // They are finished now, not when their last step was fetched.
    onLanded(profile, record && { ...record, createdAt: new Date().toISOString() });
  }, [onLanded]);

  const advance = useCallback(async (given: readonly GivenAnswer[], hold: number) => {
    const mine = ++run.current;
    setPending(given);
    setStalled(false);
    const [next] = await Promise.all([stepAfter(given), new Promise((resolve) => setTimeout(resolve, hold))]);
    if (run.current !== mine) return;
    if (!next) {
      setStalled(true);
      return;
    }
    // With nothing new answered there were none left to ask, and nowhere new to land.
    if (!next.question && next.result && given.length > before.length) return void land(next.result);
    // An answer is a step: the browser's Back is the question before.
    const to = given.length - before.length;
    if (to > 0) window.history.pushState({ question: to }, '');
    setAsked((prev) => [...prev.slice(0, to), { step: next, answers: given }]);
    setAt(to);
    setPending(null);
  }, [stepAfter, land, before]);

  const onPop = useEffectEvent(() => {
    if (rewinding.current) return;
    // Away from an answer still being sent: it is dropped with its step.
    run.current++;
    setPending(null);
    setStalled(false);
    setAt(Math.max(0, Math.min(stepNow(), asked.length - 1)));
  });
  useEffect(() => {
    // Opened again partway (a reload, or back from another page), it starts over, and so do its steps.
    rewinding.current = true;
    void rewind(stepNow()).then(() => {
      rewinding.current = false;
    });
    const pop = () => onPop();
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    if (!first) void advance(before, 0);
    // Arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => void run.current++, []);

  const handleAnswer = useCallback((option: number) => {
    if (pending || !step?.question) return;
    void advance([...answers, { questionId: step.question.id, option }], ADVANCE_MS);
  }, [pending, step, answers, advance]);

  const retry = useCallback(() => {
    if (pending && stalled) void advance(pending, 0);
  }, [pending, stalled, advance]);

  const handleBack = useCallback(() => {
    if (!pending && at > 0) window.history.back();
  }, [pending, at]);

  const stop = step?.question ? step.result : null;
  return {
    step,
    isNavigating: pending !== null,
    stalled,
    /** An answer has been given, whether or not the next question is here. */
    answered: at > 0 || (!!step && pending !== null),
    canGoBack: at > 0,
    handleAnswer,
    retry,
    handleBack,
    /** Stop here and keep what was answered, when that is enough to land on. */
    finish: stop && !pending ? () => void land(stop) : null,
  };
}
