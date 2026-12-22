#!/usr/bin/env -S npx tsx
/**
 * Does Cotidal know someone's taste better than a chatbot does, from the same ratings?
 *
 *   npm run eval:taste -- --template > ratings.csv      a sheet to fill in: each person scores what they've had, 1 to 9
 *   npm run eval:taste -- ratings.csv                   Cotidal against what everyone else thought
 *   npm run eval:taste -- ratings.csv --chat            and against a chatbot (Workers AI; a few cents)
 *   npm run eval:taste -- --sample [--chat]             made-up people, to check it runs. Proves nothing about taste.
 *
 * `--chat` needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, and sends the scores and drinks to the model,
 * never the names. `--model` picks another. Keep the ratings file out of the repository: it is about real people.
 * What the numbers mean: docs/generation.md, Is it better than a chatbot.
 */
import { readFileSync } from 'node:fs';
import { runModel } from '../src/lib/generation';
import { staples } from '../src/lib/map/drawn';
import { chatPrompt, cotidal, everyoneElse, interval, MIN_RATINGS, parseRatings, readAnswer, samplePeople, scorePerson, trialsFor, type Person, type Predictor } from './taste-eval';

const args = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const model = has('--model') ? args[args.indexOf('--model') + 1] : '@cf/zai-org/glm-5.3';
/** Fewer people than this and one of them can decide it. */
const ENOUGH_PEOPLE = 10;

let asked = 0;
let left = 0;
/** A chatbot, asked again once if it leaves a drink out; still missing, it is given a 5 and counted. */
const chatbot: Predictor = async (trial) => {
  const found = new Map<string, number>();
  for (let attempt = 0; attempt < 2 && found.size < trial.hidden.length; attempt++) {
    const res = await runModel(model, { messages: [{ role: 'user', content: chatPrompt(trial) }], max_tokens: 8000, temperature: 0 }).catch((err: Error) => {
      console.error(`  ${err.message}`);
      return null;
    });
    const choice = (res?.choices as { message?: { content?: string } }[] | undefined)?.[0]?.message?.content ?? res?.response;
    if (typeof choice === 'string') readAnswer(choice, trial.hidden).forEach((score, name) => found.set(name, score));
  }
  for (const { drink } of trial.hidden) {
    asked++;
    if (!found.has(drink.name)) {
      left++;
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

async function main() {
  if (has('--template')) {
    console.log(['person,drink,score', ...staples.map((d) => `NAME,${d.name.includes(',') ? `"${d.name}"` : d.name},`)].join('\n'));
    return;
  }
  const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--model');
  if (!file && !has('--sample')) throw new Error('Give a ratings file, or --template, or --sample.');
  const { people: all, problems } = file ? parseRatings(readFileSync(file, 'utf8')) : { people: samplePeople(10, staples.filter((_, i) => i % 2 === 0)), problems: [] };
  if (problems.length > 0) throw new Error(`Fix these first:\n${problems.join('\n')}`);
  const people: Person[] = all.filter((p) => p.ratings.length >= MIN_RATINGS);
  if (people.length < 2) throw new Error(`Needs at least two people with ${MIN_RATINGS} ratings each.`);

  const contenders: [string, Predictor][] = [['Cotidal', cotidal], ['Everyone else’s scores', everyoneElse], ...(has('--chat') ? [[`Chatbot (${model.split('/').pop()})`, chatbot] as [string, Predictor]] : [])];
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
  if (left > 0) console.log(`\nThe chatbot gave no score for ${left} of ${asked} drinks; each was counted as a 5.`);
  if (people.length < ENOUGH_PEOPLE) console.log(`\nOnly ${people.length} people: treat this as a hint. ${ENOUGH_PEOPLE} or more is a result.`);
  if (!file) console.log('\nThese people are made up from our own map, so Cotidal should win. This only shows the test runs.');
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
