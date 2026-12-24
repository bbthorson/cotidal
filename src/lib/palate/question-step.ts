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

/** How many a second visit asks: enough to move the map, few enough to answer on a whim. */
export const MORE_QUESTIONS = 3;

export interface QuestionStep {
  /** What to ask, or `null` when they are done (`result`). */
  question: AskedQuestion | null;
  /** Which question of this visit it is, counted from 1, and the most there can be. */
  number: number;
  atMost: number;
  /** How far along, 0 to 100: on a first visit, how sure the answers so far make it. */
  progress: number;
  /** Where the answers point so far, for the map. */
  axes: Record<'x' | 'y', AxisBelief>;
  /**
   * Where the answers land, and the answers as the record that keeps them:
   * once they are done, and on a second visit after any new one, which can stop there.
   */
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

/**
 * `earlier` is how many of the answers, from the first, were given on earlier
 * visits. With any, this visit adds to them: a few questions not asked before
 * (`MORE_QUESTIONS`), those that would tell the most.
 *
 * `null` when the answers can't be read: a question or an option that isn't
 * ours, or one question answered twice.
 */
export function nextStep(given: readonly GivenAnswer[], earlier = 0): QuestionStep | null {
  if (earlier > given.length) return null;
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
  const now = taken.length - earlier;
  const atMost = earlier ? Math.min(MORE_QUESTIONS, questions.length - earlier) : MAX_QUESTIONS;
  const next = (earlier ? now >= atMost : isComplete(belief)) ? null : selectNextQuestion(belief, answered);
  return {
    question: next && shown(next),
    number: Math.min(now + 1, atMost),
    atMost,
    // A first visit ends when the answers agree; a later one after a set number.
    progress: earlier ? (atMost ? (now / atMost) * 100 : 100) : getConfidenceProgress(belief),
    axes: belief.axes,
    result: next && !(earlier && now) ? null : { profile: beliefToProfile(belief), answers: toElicitationRecord(belief.responses) },
  };
}
