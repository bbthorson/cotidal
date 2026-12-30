import { expect, test } from 'vitest';
import { tasteNotes } from '../../src/lib/copy';
import { questions } from '../../src/lib/palate/discovery-questions';

/** What the questions say of taste science is sourced, short, and never about the reader (docs/sensory-science.md, Taste notes). */

test('each note follows a question we ask, and no question has two', () => {
  const ids = new Set(questions.map((q) => q.id));
  const after = tasteNotes.map((n) => n.after);
  expect(after.filter((id) => !ids.has(id))).toEqual([]);
  expect(new Set(after).size).toBe(after.length);
});

test.each(tasteNotes.map((n) => [n.after, n] as const))('%s: one short sentence, with a paper behind it', (_, { text, sources }) => {
  expect(text.length).toBeLessThanOrEqual(110);
  expect(text.match(/[.!?]/g)).toEqual(['.']);
  expect(sources.length).toBeGreaterThan(0);
  for (const s of sources) {
    expect(s.url).toMatch(/^https:\/\/doi\.org\/10\./);
    expect(s.title && s.author && s.year).toBeTruthy();
  }
});

test('no note says what someone is like, or that a liking ought to change', () => {
  for (const { text } of tasteNotes) expect(text).not.toMatch(/\byou(’re| are|’ll| will| can)\b|your (genes|tongue)|supertaster|acquired|learn to/i);
});
