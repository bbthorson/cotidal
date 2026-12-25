/**
 * How well a question typed at a bar is understood, against the real model
 * (docs/generation.md, Asking in your own words):
 *
 *   CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… npm run eval:ask
 *
 * Each question in `tests/fixtures/bar-questions.json` says what must be
 * understood; anything else read into it is printed beside it, with the drinks
 * our own code then finds. Run it after changing the model or the prompt.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { askLibrary, type Ask } from '../src/lib/drinks/ask';
import { readAsk } from '../src/lib/drinks/ask-reader.server';
import { drinkDatabase } from '../src/lib/drinks/data';
import type { Register } from '../src/lib/drinks/register';

type Want = Partial<Record<keyof Ask, string | boolean | string[]>> | null;
const questions = JSON.parse(readFileSync('tests/fixtures/bar-questions.json', 'utf8')) as { ask: string; want: Want }[];

const register: Register = Object.fromEntries(
  readdirSync('src/content/drinks').map((file) => {
    const entry = readFileSync(`src/content/drinks/${file}`, 'utf8');
    const name = /^name:\s*"?(.+?)"?$/m.exec(entry)?.[1] ?? file;
    const block = /^ingredients:\n((?: {2}- .*\n)+)/m.exec(entry)?.[1] ?? '';
    return [name, { slug: file.replace('.md', ''), title: name, build: [...block.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]).join(' · ') }];
  })
);

/** The answer in words, so a wanted value can be looked for in it. */
const said = (ask: Ask, key: keyof Ask): string[] => {
  const value = ask[key];
  return (Array.isArray(value) ? value.flat() : [value]).map((v) => (typeof v === 'object' && v ? v.name : String(v)).toLowerCase());
};
const understood = (ask: Ask | null, want: Want) =>
  want === null
    ? ask === null
    : !!ask && Object.entries(want).every(([key, value]) => [value].flat().every((v) => said(ask, key as keyof Ask).some((s) => s.includes(String(v).toLowerCase()))));

/** Sent any faster, the provider starts refusing (error 3021). */
const AT_ONCE = 5;
const EVERY_MS = 4_000;

let right = 0;
let refused = 0;
const times: number[] = [];
console.info = () => {};
for (let i = 0; i < questions.length; i += AT_ONCE) {
  const batch = questions.slice(i, i + AT_ONCE);
  const pause = new Promise((resolve) => setTimeout(resolve, EVERY_MS));
  const answers = await Promise.all(batch.map(async (q) => {
    const start = performance.now();
    const read = await readAsk(q.ask);
    times.push(performance.now() - start);
    return read;
  }));
  batch.forEach((q, n) => {
    const read = answers[n];
    const ok = !!read && understood(read.ask, q.want);
    if (ok) right += 1;
    if (!read) refused += 1;
    const ask = read?.ask;
    const parts = ask ? (Object.keys(ask) as (keyof Ask)[]).filter((k) => ask[k] && String(said(ask, k))).map((k) => (said(ask, k).join() === 'false' || said(ask, k).join() === 'null' ? '' : `${k}: ${said(ask, k).join(', ')}`)).filter(Boolean) : ['nothing'];
    const found = ask ? askLibrary(ask, drinkDatabase, register) : [];
    console.log(`${ok ? '  ' : read ? '✗ ' : '! '}${q.ask}\n     ${parts.join(' | ')}\n     ${found.length} drinks: ${found.slice(0, 7).map((d) => d.name).join(', ')}`);
  });
  await pause;
}
times.sort((a, b) => a - b);
console.log(`\n${right} of ${questions.length} understood, ${refused} never answered; typical time ${(times[times.length >> 1] / 1000).toFixed(1)} s, slowest ${(times.at(-1)! / 1000).toFixed(1)} s`);
if (right / questions.length < 0.9) process.exitCode = 1;
