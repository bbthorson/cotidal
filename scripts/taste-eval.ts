import { drinkDatabase, type Drink } from '../src/lib/drinks/data';
import { matchDrink } from '../src/lib/drinks/search';
import type { RatedRecord } from '../src/lib/palate/ratings';
import { buildTerrain, drinkHeight, type TerrainStart } from '../src/lib/palate/terrain';

/**
 * The scoring behind `eval-taste.ts`: hide some of each person's ratings,
 * predict them from the rest, and see who orders them best. Pure, so
 * `tests/unit/taste-eval.test.ts` can check it with no model.
 */

export interface Person {
  name: string;
  ratings: { drink: Drink; score: number }[];
  /** Where the questions put them; with none, the middle, as the app has it for a guest who skipped them. */
  start?: TerrainStart;
}

/** One question: from what is shown, how would they score the hidden? */
export interface Trial {
  person: Person;
  shown: Person['ratings'];
  hidden: Person['ratings'];
}

/** Answers a trial with a score for each hidden drink, by name. */
export type Predictor = (trial: Trial, everyone: readonly Person[]) => Promise<Map<string, number>> | Map<string, number>;

/** Fewer than this and there is too little to show, or to hide. */
export const MIN_RATINGS = 10;

/** `person,drink,score`, one a line, with or without that heading. A drink the map does not have is an error, not a guess. */
export function parseRatings(csv: string): { people: Person[]; problems: string[] } {
  const people = new Map<string, Person>();
  const problems: string[] = [];
  csv.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || (i === 0 && /^person,/i.test(line))) return;
    const m = /^([^,]+),\s*(?:"([^"]+)"|(.+?))\s*,\s*([^,]*)$/.exec(line);
    // Left blank: a drink they have not had.
    if (m && !m[4].trim()) return;
    const drink = m && matchDrink(m[2] ?? m[3]);
    const score = Number(m?.[4]);
    if (!m || !drink || !Number.isInteger(score) || score < 1 || score > 9) {
      problems.push(`line ${i + 1}: ${line}`);
      return;
    }
    const name = m[1].trim();
    const person = people.get(name) ?? { name, ratings: [] };
    if (person.ratings.some((r) => r.drink.name === drink.name)) problems.push(`line ${i + 1}: ${name} rated ${drink.name} twice`);
    else person.ratings.push({ drink, score });
    people.set(name, person);
  });
  return { people: [...people.values()], problems };
}

/** A repeatable shuffle, so two runs hide the same drinks. */
export function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Each person's ratings split into `folds`, each hidden once and predicted from the rest. */
export function trialsFor(people: readonly Person[], folds = 4, seed = 1): Trial[] {
  const next = random(seed);
  return people.flatMap((person) => {
    const mixed = person.ratings.map((r) => ({ r, at: next() })).sort((a, b) => a.at - b.at).map(({ r }) => r);
    return Array.from({ length: folds }, (_, f) => ({
      person,
      shown: mixed.filter((_, i) => i % folds !== f),
      hidden: mixed.filter((_, i) => i % folds === f),
    }));
  });
}

/** Cotidal: the height of each hidden drink on the ground the shown ones make, as a menu is ranked. */
export const cotidal: Predictor = ({ person, shown, hidden }) => {
  const ratings: RatedRecord[] = shown.map((r) => ({ drink: { name: r.drink.name }, rating: { hedonic: r.score } }));
  const terrain = buildTerrain(person.start ?? { x: 0, y: 0 }, ratings);
  return new Map(hidden.map(({ drink }) => [drink.name, drinkHeight(terrain, drink).rating]));
};

const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** Popularity: what everyone else gave the drink, or gave everything when nobody else rated it. Knows nothing of the person. */
export const everyoneElse: Predictor = ({ person, hidden }, everyone) => {
  const others = everyone.filter((p) => p !== person).flatMap((p) => p.ratings);
  const overall = others.length > 0 ? mean(others.map((r) => r.score)) : 5;
  return new Map(
    hidden.map(({ drink }) => {
      const theirs = others.filter((r) => r.drink.name === drink.name).map((r) => r.score);
      return [drink.name, theirs.length > 0 ? mean(theirs) : overall];
    })
  );
};

/** What a chatbot is asked: the same ratings, in words, and the same hidden drinks. */
export function chatPrompt({ shown, hidden }: Trial): string {
  return [
    'Someone rated these drinks from 1 (didn’t like it at all) to 9 (a favorite):',
    ...shown.map((r) => `${r.drink.name}: ${r.score}`),
    '',
    'Using what you know about these drinks, predict how they would rate each drink below, from 1 to 9. Decimals are fine, and avoid ties. Answer with one line per drink, "name: score", and nothing else.',
    ...hidden.map((r) => r.drink.name),
  ].join('\n');
}

/** The scores in a chatbot's answer; a hidden drink it left out is missing, for the caller to count. */
export function readAnswer(text: string, hidden: Person['ratings']): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^[\s*•-]*(.+?)\**\s*:\s*\**\s*(\d+(?:\.\d+)?)/.exec(line);
    const drink = m && hidden.find((r) => r.drink.name.toLowerCase() === m[1].trim().toLowerCase());
    if (m && drink) out.set(drink.drink.name, Math.min(9, Math.max(1, Number(m[2]))));
  }
  return out;
}

export interface Score {
  /** Of every two hidden drinks they scored differently, how often the better one was put first: 0.5 is a coin toss. */
  order: number;
  /** How far off the predicted score was, in points. */
  miss: number;
}

/** One person's score for one predictor, over all their trials; null when they scored everything the same. */
export function scorePerson(trials: readonly { hidden: Person['ratings']; predicted: ReadonlyMap<string, number> }[]): Score | null {
  let right = 0;
  let pairs = 0;
  const misses: number[] = [];
  for (const { hidden, predicted } of trials) {
    hidden.forEach((a, i) => {
      const pa = predicted.get(a.drink.name)!;
      misses.push(Math.abs(pa - a.score));
      for (const b of hidden.slice(i + 1)) {
        if (a.score === b.score) continue;
        const pb = predicted.get(b.drink.name)!;
        pairs++;
        right += pa === pb ? 0.5 : pa > pb === a.score > b.score ? 1 : 0;
      }
    });
  }
  return pairs === 0 ? null : { order: right / pairs, miss: mean(misses) };
}

/** The middle 95% of the average, resampling people: what another group this size might have shown. */
export function interval(perPerson: readonly number[], seed = 1, rounds = 2000): [number, number] {
  const next = random(seed);
  const means = Array.from({ length: rounds }, () => mean(perPerson.map(() => perPerson[Math.floor(next() * perPerson.length)]))).sort((a, b) => a - b);
  return [means[Math.floor(rounds * 0.025)], means[Math.floor(rounds * 0.975)]];
}

/**
 * Made-up people, to check the harness runs. They like drinks near two
 * hidden places on our own map, so Cotidal should win: that proves the
 * plumbing and nothing else.
 */
export function samplePeople(count: number, drinks: readonly Drink[] = drinkDatabase, seed = 7): Person[] {
  const next = random(seed);
  const spread = () => next() * 16 - 8;
  const noise = () => (next() + next() + next() - 1.5) * 1.6;
  return Array.from({ length: count }, (_, i) => {
    const homes = [0, 1].map(() => ({ x: spread(), y: spread() }));
    return {
      name: `made-up ${i + 1}`,
      ratings: drinks.map((drink) => {
        const near = Math.max(...homes.map((h) => Math.exp(-((h.x - drink.x) ** 2 + (h.y - drink.y) ** 2) / (2 * 4 ** 2))));
        return { drink, score: Math.min(9, Math.max(1, Math.round(3 + 5.5 * near + noise()))) };
      }),
    };
  });
}
