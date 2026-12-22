/**
 * How well a drink we do not have is placed on the map, against the real
 * model (docs/generation.md, Placing any drink):
 *
 *   CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… npm run eval:placing
 *
 * Each cocktail with a written recipe is taken off the list and placed from
 * its ingredients alone, then compared with where it really sits; a list of
 * bottles is matched to our styles; and lines that say nothing must be left
 * alone. Run it after changing the model, the prompt or `placeHouse`. Under a cent.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { drinkDatabase, type Drink, type PlacedDrink } from '../src/lib/drinks/data';
import { needsReading, placeHouse, readingLine } from '../src/lib/drinks/house-drink';
import { styleInName } from '../src/lib/drinks/ingredient-match';
import { addMenuLines, type MenuItem } from '../src/lib/drinks/menu-rank';
import { readMenuLines } from '../src/lib/drinks/menu-reader.server';
import { quadrantIdFor } from '../src/lib/map/coordinates';

/** As many as a menu has, held out together: the model never sees the answer on its list. */
const AT_ONCE = 12;

const recipes = readdirSync('src/content/drinks').flatMap((file) => {
  const entry = readFileSync(`src/content/drinks/${file}`, 'utf8');
  const drink = drinkDatabase.find((d) => d.name === /^name:\s*"(.+)"$/m.exec(entry)?.[1]);
  const block = /^ingredients:\n((?: {2}- .*\n)+)/m.exec(entry)?.[1] ?? '';
  const madeOf = [...block.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]);
  return drink?.type === 'Cocktail' && madeOf.length > 1 ? [{ drink, madeOf: madeOf.join(', ') }] : [];
});
// Spread through the alphabet, so a batch is not all of one family.
const batches = Array.from({ length: Math.ceil(recipes.length / AT_ONCE) }, (_, b, n = Math.ceil(recipes.length / AT_ONCE)) => recipes.filter((_r, i) => i % n === b));

const itemFor = (line: string): MenuItem => addMenuLines([], line, {})[0];

function report(what: string, placed: readonly { at: PlacedDrink | null; truth: Drink }[]) {
  const got = placed.flatMap(({ at, truth }) => (at ? [{ off: Math.hypot(at.x - truth.x, at.y - truth.y), same: quadrantIdFor(at.x, at.y) === quadrantIdFor(truth.x, truth.y) }] : []));
  const offs = got.map((g) => g.off).sort((a, b) => a - b);
  const rms = Math.sqrt(offs.reduce((sum, o) => sum + o * o, 0) / offs.length);
  console.log(`${what.padEnd(30)} placed ${got.length}/${placed.length}, right region ${Math.round((100 * got.filter((g) => g.same).length) / got.length)}%, off by ${rms.toFixed(1)} (RMS), half within ${offs[offs.length >> 1].toFixed(1)}`);
}

const placed = await Promise.all(
  batches.map(async (batch) => {
    const out = new Set(batch.map((r) => r.drink));
    const items = batch.map((r) => itemFor(`House drink — ${r.madeOf}`));
    const read = await readMenuLines(items.map(readingLine), { drinks: drinkDatabase.filter((d) => !out.has(d)) });
    if (!read) throw new Error('The model could not be asked: see the outcome above.');
    return batch.map((r, i) => ({
      truth: r.drink,
      ours: items[i].house ?? null,
      model: placeHouse({ ...items[i], directional: null }, read[i]),
      both: placeHouse(items[i], read[i]),
      app: needsReading(items[i]) ? placeHouse(items[i], read[i]) : (items[i].house ?? null),
    }));
  })
);
console.log(`\n${recipes.length} cocktails, each placed without itself on the model’s list (our own code was set from these, so its figures flatter it):`);
const rows = placed.flat();
report('Ingredients alone (a guest)', rows.map((r) => ({ at: r.ours, truth: r.truth })));
report('Model alone', rows.map((r) => ({ at: r.model, truth: r.truth })));
report('Both', rows.map((r) => ({ at: r.both, truth: r.truth })));
report('As the app does (a member)', rows.map((r) => ({ at: r.app, truth: r.truth })));

const bottles = JSON.parse(readFileSync('tests/fixtures/bottles.json', 'utf8')) as { line: string; style: string[] }[];
const vague = ['The Velvet Fox', 'Midnight Special', 'Bartender’s Choice', 'House Burger, fries', 'Lost in Translation', 'Truffle Fries', 'Penny Dreadful', 'Number Nine'];
const [wines, silent] = await Promise.all([readMenuLines(bottles.map((b) => b.line)), readMenuLines(vague)]);
const named = bottles.map((b) => styleInName({ label: b.line })?.name);
console.log(`\n${bottles.length} bottles and taps, matched to our styles:`);
console.log(`By the style in the name: ${named.filter((n, i) => n && bottles[i].style.includes(n)).length} right, ${named.filter((n, i) => n && !bottles[i].style.includes(n)).length} wrong`);
const missed = bottles.filter((b, i) => !b.style.includes(wines?.[i][0]?.name ?? ''));
console.log(`By the model: ${bottles.length - missed.length} right${missed.length ? `; missed ${missed.map((b) => b.line).join('; ')}` : ''}`);
console.log(`\n${vague.length} lines that say nothing: ${silent?.filter((like) => like.length === 0).length} left alone`);
