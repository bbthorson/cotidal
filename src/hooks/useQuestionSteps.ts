import { useCallback, useEffect, useRef } from 'react';
import { nextQuestion } from '@/lib/api-client';
import type { GivenAnswer, QuestionStep } from '@/lib/palate/question-step';

/**
 * How long the chosen plate holds its letterpress offset before the next
 * question replaces it. Long enough to see the choice land; short enough
 * that the quiz still feels like it advances on its own.
 */
export const ADVANCE_MS = 450;

/** A step on screen, and the answers that led to it. */
export interface Asked {
  step: QuestionStep;
  answers: readonly GivenAnswer[];
}

/**
 * What the server says follows some answers (`POST /api/questions`), asked
 * once for each. While a question is `up`, what follows each of its options is
 * already being fetched, so a tap rarely waits, and a question read before the
 * signal went can still be answered.
 */
export function useQuestionSteps(up: Asked | null, earlier: number, guess = false) {
  const steps = useRef(new Map<string, Promise<QuestionStep | null>>());

  const stepAfter = useCallback((given: readonly GivenAnswer[]) => {
    const key = JSON.stringify(given);
    const known = steps.current.get(key);
    if (known) return known;
    const asking = nextQuestion(given, earlier, guess).then((next) => {
      // A failure is not an answer: the next ask tries again.
      if (!next) steps.current.delete(key);
      return next;
    });
    steps.current.set(key, asking);
    return asking;
  }, [earlier, guess]);

  const step = up?.step;
  const answers = up?.answers;
  useEffect(() => {
    const question = step?.question;
    if (question && answers) question.options.forEach((_, option) => void stepAfter([...answers, { questionId: question.id, option }]));
  }, [step, answers, stepAfter]);

  return stepAfter;
}
