import type { ElicitationRecord } from '../atproto/elicitation-record';
import {
  answerQuestions,
  beliefToProfile,
  createInitialBelief,
  getConfidenceProgress,
  isComplete,
  MAX_QUESTIONS,
  type AxisBelief,
} from './belief-state';
import { QUESTION_CATEGORIES, questions, type Question } from './discovery-questions';
import { toElicitationRecord } from './elicitation';
import type { UserProfile } from './profile';
import { selectNextQuestion } from './question-selector';

/**
 * One step of the questions: given every answer so far, what to ask next, or
 * where they landed. It holds nothing between calls, so whoever asks (the
 * card through `POST /api/questions`, a page, a chat tool) keeps the answers.
 * What an option is worth never leaves here with the question.
 */

/** An answer, as it is sent: which question, and which of its options (from 0). */
export interface GivenAnswer {
  questionId: string;
  option: number;
}

/** A question as it is shown. */
export interface AskedQuestion {
  id: string;
  type: 'triad' | 'pair' | 'single';
  /** The eyebrow over it. */
  label: string;
  text: string;
  subtitle?: string;
  options: { text: string; note?: string }[];
}

export interface QuestionStep {
  /** What to ask, or `null` when they are done (`result`). */
  question: AskedQuestion | null;
  /** Which question this is, counted from 1, and the most there can be. */
  number: number;
  atMost: number;
  /** How sure the answers so far make it, 0 to 100. */
  progress: number;
  /** Where the answers point so far, for the map. */
  axes: Record<'x' | 'y', AxisBelief>;
  /** Once done: the coordinate, and the answers as the record that keeps them. */
  result: { profile: UserProfile; answers: ElicitationRecord | null } | null;
}

const shown = ({ id, type, category, text, subtitle, options }: Question): AskedQuestion => ({
  id,
  type: type === 'triad' || type === 'pair' ? type : 'single',
  label: QUESTION_CATEGORIES.find((c) => c.id === category)!.label,
  text,
  ...(subtitle ? { subtitle } : {}),
  options: options.map((o) => ({ text: o.text, ...(o.note ? { note: o.note } : {}) })),
});

/** `null` when the answers can't be read: a question or an option that isn't ours, or one question answered twice. */
export function nextStep(given: readonly GivenAnswer[]): QuestionStep | null {
  const answered = new Set<string>();
  const taken = [];
  for (const { questionId, option } of given) {
    const question = questions.find((q) => q.id === questionId);
    const chosen = question?.options[option];
    if (!question || !chosen || answered.has(questionId)) return null;
    answered.add(questionId);
    taken.push({ question, option: chosen });
  }

  const belief = answerQuestions(createInitialBelief(), taken);
  const next = isComplete(belief) ? null : selectNextQuestion(belief, answered);
  return {
    question: next && shown(next),
    number: Math.min(taken.length + 1, MAX_QUESTIONS),
    atMost: MAX_QUESTIONS,
    progress: getConfidenceProgress(belief),
    axes: belief.axes,
    result: next ? null : { profile: beliefToProfile(belief), answers: toElicitationRecord(belief.responses) },
  };
}
