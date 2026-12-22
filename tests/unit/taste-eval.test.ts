import { expect, test } from 'vitest';
import { staples } from '../../src/lib/map/drawn';
import { chatPrompt, cotidal, everyoneElse, interval, parseRatings, readAnswer, samplePeople, scorePerson, trialsFor } from '../../scripts/taste-eval';

const people = samplePeople(6, staples);
const trials = trialsFor(people);

test('every rating is hidden once, and never shown while it is', () => {
  for (const p of people) {
    const own = trials.filter((t) => t.person === p);
    expect(own.flatMap((t) => t.hidden.map((r) => r.drink.name)).sort()).toEqual(p.ratings.map((r) => r.drink.name).sort());
    for (const t of own) expect(t.shown.some((s) => t.hidden.includes(s))).toBe(false);
  }
});

test('no contender can see a hidden score', () => {
  const [t] = trials;
  // The same trial with every hidden score changed: nothing predicted or asked may change with it.
  const other = { ...t, hidden: t.hidden.map((r) => ({ ...r, score: 10 - r.score })) };
  expect(cotidal(other, people)).toEqual(cotidal(t, people));
  expect(everyoneElse(other, people)).toEqual(everyoneElse(t, people));
  expect(chatPrompt(other)).toBe(chatPrompt(t));
  expect(chatPrompt(t)).not.toContain(t.person.name);
});

test('a perfect guess orders everything, its reverse nothing, and one score for all is a coin toss', () => {
  const [{ hidden }] = trials;
  const guess = (f: (score: number) => number) => scorePerson([{ hidden, predicted: new Map(hidden.map((r) => [r.drink.name, f(r.score)])) }])!;
  expect(guess((s) => s)).toEqual({ order: 1, miss: 0 });
  expect(guess((s) => -s).order).toBe(0);
  expect(guess(() => 5).order).toBe(0.5);
});

test('it finds a taste that lies on the map', async () => {
  const scores = await Promise.all(people.map(async (p) => scorePerson(await Promise.all(trials.filter((t) => t.person === p).map(async (t) => ({ ...t, predicted: await cotidal(t, people) }))))!.order));
  expect(interval(scores)[0]).toBeGreaterThan(0.6);
});

test('a sheet is read by any name a drink goes by; blanks are skipped and mistakes are said', () => {
  const { people: read, problems } = parseRatings('person,drink,score\nA,negroni,8\nA,Mojito,\nA,Negroni,3\nB,"Paloma",11\nB,Zorp,5\nB,Paloma,5');
  expect(read.map((p) => [p.name, p.ratings.map((r) => [r.drink.name, r.score])])).toEqual([['A', [['Negroni', 8]]], ['B', [['Paloma', 5]]]]);
  expect(problems).toHaveLength(3);
});

test('a chatbot’s answer is read line by line, and what it left out is missing', () => {
  const hidden = people[0].ratings.slice(0, 3);
  const [a, b, c] = hidden.map((r) => r.drink.name);
  const answer = readAnswer(`Sure!\n- **${a}**: 7.5\n${b}: 12\nUnknown: 3`, hidden);
  expect([answer.get(a), answer.get(b), answer.has(c)]).toEqual([7.5, 9, false]);
});
