import { test, expect } from 'vitest';
import { createInitialBelief, answerQuestion } from '../../src/lib/palate/belief-state';
import { askable, OPENER_IDS, selectNextQuestion, expectedGain } from '../../src/lib/palate/question-selector';
import { questions, type Question } from '../../src/lib/palate/discovery-questions';

/**
 * The selector's contract, not its path: what makes a question worth asking.
 * Which question comes fifth depends on the answers, so no test names it.
 */

const synthetic = (options: Question['options']): Question => ({
  id: 'synthetic',
  tier: 'architecture',
  category: 'palate',
  sectionNumber: '00',
  text: 'synthetic',
  primaryAxis: 'x',
  options,
});

test('Selector: a question whose answers all place you alike tells us nothing', async () => {
  const same = synthetic([
    { text: 'a', dx: 2, dy: 0 },
    { text: 'b', dx: 2, dy: 0 },
  ]);
  const apart = synthetic([
    { text: 'a', dx: -4, dy: 0 },
    { text: 'b', dx: 4, dy: 0 },
  ]);
  const belief = createInitialBelief();
  expect(expectedGain(belief, same)).toBeCloseTo(0, 10);
  expect(expectedGain(belief, apart)).toBeGreaterThan(0);
});

test('Selector: a question that can settle an open aversion is worth more', async () => {
  const flagged = synthetic([
    { text: 'a', dx: -4, dy: 0, filterFlag: { key: 'dislikesSmoke', value: true } },
    { text: 'b', dx: 4, dy: 0, filterFlags: { dislikesSmoke: false } },
  ]);
  const plain = synthetic(flagged.options.map(({ text, dx, dy }) => ({ text, dx, dy })));

  const open = createInitialBelief();
  expect(expectedGain(open, flagged)).toBeGreaterThan(expectedGain(open, plain));

  const settled = { ...open, filters: { ...open.filters, dislikesSmoke: false } };
  expect(expectedGain(settled, flagged)).toBeCloseTo(expectedGain(settled, plain), 10);
});

test('Selector: an axis already pinned down is worth less to ask about', async () => {
  const onX = synthetic([
    { text: 'a', dx: -4, dy: 0 },
    { text: 'b', dx: 4, dy: 0 },
  ]);
  let sure = createInitialBelief();
  for (let i = 0; i < 6; i++) sure = answerQuestion(sure, onX, onX.options[1]);
  expect(expectedGain(sure, onX)).toBeLessThan(expectedGain(createInitialBelief(), onX));
});

test('Selector: opens on what to reach for and what to send back, and never offers bitter to send back to someone who reached for it', () => {
  const best = selectNextQuestion(createInitialBelief())!;
  expect(best.id).toBe(OPENER_IDS[0]);
  for (const [option, offered] of [[0, true], [2, false]] as const) {
    let belief = answerQuestion(createInitialBelief(), best, best.options[option]);
    const back = selectNextQuestion(belief)!;
    expect(back.text).toBe(questions.find((q) => q.id === OPENER_IDS[1])!.text);
    expect(back.options.some((o) => o.text === 'Bitter')).toBe(offered);
    // Nor is the other one of the two asked later.
    belief = answerQuestion(belief, back, back.options[0]);
    expect(askable(belief).some((q) => q.text === back.text)).toBe(false);
  }
});

test('Selector: the first question is laid out as the map is, a quarter an answer', () => {
  const [topLeft, topRight, bottomLeft, bottomRight] = questions.find((q) => q.id === OPENER_IDS[0])!.options;
  for (const o of [topLeft, bottomLeft]) expect(o.dx).toBeLessThan(0);
  for (const o of [topRight, bottomRight]) expect(o.dx).toBeGreaterThan(0);
  for (const o of [topLeft, topRight]) expect(o.dy).toBeGreaterThan(0);
  for (const o of [bottomLeft, bottomRight]) expect(o.dy).toBeLessThan(0);
});

test('Selector: never repeats a question and runs out cleanly', async () => {
  let belief = createInitialBelief();
  const asked = new Set<string>();
  // All but the one another stood in for.
  for (let i = 0; i < questions.length - 1; i++) {
    const q = selectNextQuestion(belief);
    expect(q).not.toBeNull();
    expect(asked.has(q!.id)).toBe(false);
    asked.add(q!.id);
    belief = answerQuestion(belief, q!, q!.options[i % q!.options.length]);
  }
  expect(selectNextQuestion(belief)).toBeNull();
});
