#!/usr/bin/env -S npx tsx
/**
 * Does Cotidal know someone's taste better than a chatbot does, from the same ratings?
 *
 *   npm run eval:taste -- --template > ratings.csv      a sheet to fill in: each person scores what they've had, 1 to 9
 *   npm run eval:taste -- ratings.csv                   Cotidal against what everyone else thought
 *   npm run eval:taste -- ratings.csv --models a,b      and against models on Workers AI: a chatbot, or Cloudflare's
 *                                                       decision models (clef-2, clairic); a few cents
 *   npm run eval:taste -- --sample map                  people made up from our own map, which favors Cotidal
 *   npm run eval:taste -- --sample ingredients          people who like ingredients, not places on the map
 *
 * `--models` needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, and sends the scores and drinks to the model,
 * never the names. Keep the ratings file out of the repository: it is about real people.
 * What the numbers mean: docs/generation.md, Is it better than a chatbot.
 */
import { existsSync, readFileSync } from 'node:fs';
import { runModel } from '../src/lib/generation';
import { staples } from '../src/lib/map/drawn';
import { drinkDatabase, type Drink } from '../src/lib/drinks/data';
import { askingOf, cotidal, everyoneElse, ingredientPeople, interval, MIN_RATINGS, parseRatings, samplePeople, scorePerson, trialsFor, type Person, type Predictor } from './taste-eval';

const args = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const valueOf = (flag: string) => (has(flag) ? args[args.indexOf(flag) + 1] : undefined);
/** `clef-2` for short; anything else by its whole name. */
const models = (valueOf('--models') ?? '').split(',').filter(Boolean).map((m) => (m.includes('/') ? m : `@cf/cloudflare/${m}`));
/** Fewer people than this and one of them can decide it. */
const ENOUGH_PEOPLE = 10;

/** What each model gave no score for. */
const left = new Map<string, number>();
/** A model, asked again once if it leaves a drink out; still missing, it is given a 5 and counted. */
const predictorOf = (model: string): Predictor => async (trial) => {
  const asking = askingOf(model);
  const found = new Map<string, number>();
  for (let attempt = 0; attempt < 2 && found.size < trial.hidden.length; attempt++) {
    const res = await runModel(model, asking.payload(trial)).catch((err: Error) => {
      console.error(`  ${err.message}`);
      return null;
    });
    if (res) asking.read(res, trial).forEach((score, name) => found.set(name, score));
  }
  for (const { drink } of trial.hidden) {
    if (!found.has(drink.name)) {
      left.set(model, (left.get(model) ?? 0) + 1);
      found.set(drink.name, 5);
    }
  }
  return found;
};

/** Run `work` over `items`, a few at a time. */
async function eachOf<T, R>(items: readonly T[], work: (item: T) => Promise<R>, atOnce = 20): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i]);
    }
  }));
  return out;
}

/** What the drinks with an entry are made of, from the entries themselves. */
function madeOf(): Map<Drink, string> {
  const out = new Map<Drink, string>();
  for (const drink of drinkDatabase) {
    const file = `src/content/drinks/${drink.slug}.md`;
    if (!existsSync(file)) continue;
    const block = /^ingredients:\n((?: {2}- .*\n)+)/m.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
    const names = [...block.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
    if (names.length > 0) out.set(drink, names.join(', '));
  }
  return out;
}

const SAMPLES: Record<string, () => Person[]> = {
  map: () => samplePeople(20, staples.filter((_, i) => i % 2 === 0)),
  ingredients: () => ingredientPeople(20, new Map([...madeOf()].filter((_, i) => i % 2 === 0))),
};

async function main() {
  if (has('--template')) {
    console.log(['person,drink,score', ...staples.map((d) => `NAME,${d.name.includes(',') ? `"${d.name}"` : d.name},`)].join('\n'));
    return;
  }
  const file = args.find((a, i) => !a.startsWith('--') && !['--models', '--sample'].includes(args[i - 1]));
  const sample = SAMPLES[valueOf('--sample') ?? ''];
  if (!file && !sample) throw new Error('Give a ratings file, or --template, or --sample map, or --sample ingredients.');
  const { people: all, problems } = file ? parseRatings(readFileSync(file, 'utf8')) : { people: sample(), problems: [] };
  if (problems.length > 0) throw new Error(`Fix these first:\n${problems.join('\n')}`);
  const people: Person[] = all.filter((p) => p.ratings.length >= MIN_RATINGS);
  if (people.length < 2) throw new Error(`Needs at least two people with ${MIN_RATINGS} ratings each.`);

  const contenders: [string, Predictor][] = [['Cotidal', cotidal], ['Everyone else’s scores', everyoneElse], ...models.map((m): [string, Predictor] => [m.split('/').pop()!, predictorOf(m)])];
  const trials = trialsFor(people);
  console.log(`\n${people.length} people, ${people.reduce((n, p) => n + p.ratings.length, 0)} ratings${all.length > people.length ? ` (${all.length - people.length} people left out: under ${MIN_RATINGS} ratings)` : ''}${file ? '' : ' — made up'}\n`);

  const byName = new Map<string, (number | null)[]>();
  for (const [name, predict] of contenders) {
    const answered = await eachOf(trials, async (t) => ({ ...t, predicted: await predict(t, people) }));
    const scores = people.map((p) => scorePerson(answered.filter((t) => t.person === p)));
    byName.set(name, scores.map((s) => s?.order ?? null));
    const real = scores.filter((s) => s !== null);
    const orders = real.map((s) => s.order);
    const [low, high] = interval(orders);
    const pct = (n: number) => `${Math.round(n * 100)}%`;
    console.log(`${name.padEnd(28)} right order ${pct(orders.reduce((a, b) => a + b, 0) / orders.length)} (likely ${pct(low)} to ${pct(high)}), off by ${(real.reduce((a, s) => a + s.miss, 0) / real.length).toFixed(1)} points`);
  }
  const ours = byName.get('Cotidal')!;
  for (const [name, theirs] of byName) {
    if (name === 'Cotidal') continue;
    const gaps = ours.flatMap((o, i) => (o === null || theirs[i] === null ? [] : [o - theirs[i]]));
    const [low, high] = interval(gaps);
    const verdict = low > 0 ? 'Cotidal is better' : high < 0 ? `${name} is better` : 'too close to call';
    console.log(`\nCotidal against ${name}: better for ${gaps.filter((g) => g > 0).length} of ${gaps.length} people. ${verdict}.`);
  }
  for (const [name, n] of left) console.log(`\n${name.split('/').pop()} gave no score for ${n} drinks; each was counted as a 5.`);
  if (people.length < ENOUGH_PEOPLE) console.log(`\nOnly ${people.length} people: treat this as a hint. ${ENOUGH_PEOPLE} or more is a result.`);
  if (!file) console.log('\nThese people are made up. This compares contenders on invented tastes, not on anyone’s real one.');
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
