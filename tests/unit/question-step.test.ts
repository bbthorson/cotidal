import { describe, expect, it } from 'vitest';
import { answerQuestion, answerQuestions, beliefToProfile, createInitialBelief, isComplete, MAX_QUESTIONS, MIN_QUESTIONS } from '@/lib/palate/belief-state';
import { questions } from '@/lib/palate/discovery-questions';
import { nextStep, type GivenAnswer } from '@/lib/palate/question-step';

/** What `POST /api/questions` answers: the quiz, one stateless step at a time. */

/** Answer by `pick` until the steps say they are done. */
function walk(pick: (n: number) => number) {
  const given: GivenAnswer[] = [];
  let step = nextStep(given)!;
  while (step.question) {
    expect(step.number).toBe(given.length + 1);
    given.push({ questionId: step.question.id, option: pick(given.length) % step.question.options.length });
    step = nextStep(given)!;
  }
  return { given, step };
}

const chosen = (given: readonly GivenAnswer[]) =>
  given.map(({ questionId, option }) => {
    const question = questions.find((q) => q.id === questionId)!;
    return { question, option: question.options[option] };
  });

describe('nextStep', () => {
  it('ends where the belief ends, with the answers as they were given', () => {
    for (let seed = 0; seed < 12; seed++) {
      const { given, step } = walk((n) => seed + n * (seed % 3));
      const belief = chosen(given).reduce((b, { question, option }) => answerQuestion(b, question, option), createInitialBelief());
      expect(given.length).toBeGreaterThanOrEqual(MIN_QUESTIONS);
      expect(given.length).toBeLessThanOrEqual(MAX_QUESTIONS);
      expect(isComplete(belief)).toBe(true);
      expect(step.result!.profile).toEqual(beliefToProfile(belief));
      expect(step.result!.answers!.answers.map((a) => ({ questionId: a.questionId, option: a.chosen }))).toEqual(given);
    }
  });

  it('gives the same place whatever order the answers are sent in', () => {
    const { given, step } = walk((n) => n);
    const back = nextStep([...given].reverse())!;
    expect(back.result!.profile.x).toBeCloseTo(step.result!.profile.x, 6);
    expect(back.result!.profile.y).toBeCloseTo(step.result!.profile.y, 6);
  });

  it('never asks one already answered', () => {
    const { given } = walk(() => 0);
    expect(new Set(given.map((a) => a.questionId)).size).toBe(given.length);
  });

  it('shows words only, never what an option is worth', () => {
    const { question } = nextStep([])!;
    expect(question!.label).toBeTruthy();
    for (const option of question!.options) expect(Object.keys(option).filter((k) => k !== 'text' && k !== 'note')).toEqual([]);
  });

  it('refuses a question or an option that is not ours, and a question answered twice', () => {
    const { id } = questions[0];
    expect(nextStep([{ questionId: 'nope', option: 0 }])).toBeNull();
    expect(nextStep([{ questionId: id, option: 99 }])).toBeNull();
    expect(nextStep([{ questionId: id, option: 0 }, { questionId: id, option: 1 }])).toBeNull();
  });
});

it('answering all at once is answering one at a time', () => {
  const { given } = walk((n) => n + 1);
  const one = chosen(given).reduce((b, { question, option }) => answerQuestion(b, question, option), createInitialBelief());
  expect(answerQuestions(createInitialBelief(), chosen(given))).toEqual(one);
});
