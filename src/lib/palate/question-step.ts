import type { ElicitationRecord } from '../atproto/elicitation-record';
import {
  answerQuestions,
  beliefToProfile,
  createInitialBelief,
  getConfidenceProgress,
  isComplete,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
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

/** How many a first guess takes, over a menu: enough to rank it roughly, and said to be rough. */
export const GUESS_QUESTIONS = 2;

export interface QuestionStep {
  /** What to ask, or `null` when they are done (`result`). */
  question: AskedQuestion | null;
  /** Which question of this visit it is, counted from 1, and the most there can be. Going on from a first guess, it counts the ones already answered. */
  number: number;
  atMost: number;
  /** They add to a taste already placed: a set few, so the count is exact. */
  adding: boolean;
  /** How far along, 0 to 100: on a first visit, how sure the answers so far make it. */
  progress: number;
  /** Where the answers point so far, for the map. */
  axes: Record<'x' | 'y', AxisBelief>;
  /**
   * Where the answers land, and the answers as the record that keeps them:
   * once they are done, and on a second visit after any new one, which can stop there.
   * `first`: they place a taste, or finish placing one, rather than add to it.
   */
  result: { profile: UserProfile; answers: ElicitationRecord | null; first: boolean } | null;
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
 * The two questions of a first guess, as a page brings them: the first, and
 * the next one too when its answer (`option`) came with the address. An option
 * it hasn't got is as good as none.
 */
export function guessSteps(option: number | null = null): { step: QuestionStep; answers: GivenAnswer[] }[] {
  const first = nextStep([], 0, true)!;
  const answers = option === null ? [] : [{ questionId: first.question!.id, option }];
  const second = answers.length > 0 ? nextStep(answers, 0, true) : null;
  return [{ step: first, answers: [] }, ...(second ? [{ step: second, answers }] : [])];
}

/**
 * `earlier` is how many of the answers, from the first, were given on earlier
 * visits. With any, this visit adds to them: a few questions not asked before
 * (`MORE_QUESTIONS`), those that would tell the most. Too few to have placed
 * anyone were a first guess, and this visit goes on to finish it.
 *
 * `guess` stops at that first guess (`GUESS_QUESTIONS`).
 *
 * `null` when the answers can't be read: a question or an option that isn't
 * ours, or one question answered twice.
 */
export function nextStep(given: readonly GivenAnswer[], earlier = 0, guess = false): QuestionStep | null {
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
  const adding = earlier >= MIN_QUESTIONS;
  const now = taken.length - (adding ? earlier : 0);
  const atMost = adding ? Math.min(MORE_QUESTIONS, questions.length - earlier) : guess ? GUESS_QUESTIONS : MAX_QUESTIONS;
  const next = (adding || guess ? now >= atMost : isComplete(belief)) ? null : selectNextQuestion(belief, answered);
  return {
    question: next && shown(next),
    number: Math.min(now + 1, atMost),
    atMost,
    adding,
    // A first visit ends when the answers agree; a later one after a set number.
    progress: adding ? (atMost ? (now / atMost) * 100 : 100) : getConfidenceProgress(belief),
    axes: belief.axes,
    result: next && !(earlier && taken.length > earlier) ? null : { profile: beliefToProfile(belief), answers: toElicitationRecord(belief.responses), first: !adding },
  };
}
