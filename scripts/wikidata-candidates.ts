/**
 * Which drinks Wikidata knows that the map does not, and which other names it
 * knows for the ones the map has: a list to read, never an import
 * (docs/drink-sources.md, Wikidata). Nothing here writes to `data.ts`. A
 * drink joins the map by hand, with a slug and a placement (by style for a
 * wine, beer or cider; by hand for a cocktail), and an alias joins only once
 * it is checked to mean that drink alone (`tests/unit/drink-match.test.ts`).
 *
 *   npx tsx scripts/wikidata-candidates.ts                      # report to stdout
 *   npx tsx scripts/wikidata-candidates.ts --out report.md      # report to a file
 *   npx tsx scripts/wikidata-candidates.ts --save raw.json      # also keep the answers
 *   npx tsx scripts/wikidata-candidates.ts --from raw.json      # re-read them offline
 *   npx tsx scripts/wikidata-candidates.ts --kind cider         # one kind only
 *
 * Wikidata is CC0, so names, ingredients and identifiers may be kept; prose is
 * never taken from anywhere (AGENTS.md, Drink and region prose). It reads
 * `query.wikidata.org`, which must be an allowed host.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { drinkDatabase, type Drink } from '../src/lib/drinks/data';
import { matchDrink, normalizeName } from '../src/lib/drinks/search';

const ENDPOINT = 'https://query.wikidata.org/sparql';
/** Wikimedia asks automated clients to name themselves; generic on purpose. */
const USER_AGENT = 'drink-catalog-candidates/0.1 (one-off script)';

/** The classes read, and what `Drink['type']` a member of each would be. */
const KINDS = {
  cocktail: { classes: ['Q134768'], type: 'Cocktail' },
  beer: { classes: ['Q1998962'], type: 'Beer' },
  cider: { classes: ['Q167296', 'Q2047030'], type: 'Cider' }, // cider, perry
  seltzer: { classes: ['Q66363580', 'Q1571448'], type: null }, // hard seltzer, alcopop: no type on the map yet
} as const satisfies Record<string, { classes: readonly string[]; type: Drink['type'] | null }>;
type KindId = keyof typeof KINDS;

/** Classes that mark a product or brand rather than a style or recipe. */
const PRODUCT_CLASSES = ['Q431289', 'Q2424752', 'Q167270']; // brand, product, trademark

interface Item {
  qid: string;
  kind: KindId;
  label: string;
  aliases: string[];
  /** A brand or product (Strongbow), not a style (dry cider) or a recipe. */
  product: boolean;
  iba: boolean;
  cocktailDbId?: string;
  ingredients: { name: string; parts?: number }[];
}

/** What the service answered, per class: kept with `--save` so a review can be re-read offline. */
interface Answer {
  items: unknown;
  ingredients: unknown;
}
interface Raw {
  fetched: string;
  kinds: Partial<Record<KindId, Answer[]>>;
}

async function sparql(query: string): Promise<unknown> {
  const url = `${ENDPOINT}?${new URLSearchParams({ query, format: 'json' })}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { accept: 'application/sparql-results+json', 'user-agent': USER_AGENT } });
    if (res.ok) return res.json();
    if (attempt >= 3 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} from ${ENDPOINT}`);
    await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
  }
}

/**
 * Members of a class: an instance of it, or of a subclass of it, or a subclass
 * itself. One class a query, as a constant: given through `VALUES`, the
 * service plans the path the wrong way round and times out.
 */
const members = (qid: string) => `{ ?item wdt:P31/wdt:P279* wd:${qid} } UNION { ?item wdt:P279+ wd:${qid} }`;

const itemsQuery = (qid: string) => `
SELECT ?item ?label (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cls), "entity/"); separator="|") AS ?classes)
       (SAMPLE(?tcdb) AS ?cocktailDb) WHERE {
  ${members(qid)}
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
  OPTIONAL { ?item skos:altLabel ?alias . FILTER(LANG(?alias) = "en") }
  OPTIONAL { ?item wdt:P31 ?cls }
  OPTIONAL { ?item wdt:P9056 ?tcdb }
} GROUP BY ?item ?label`;

const ingredientsQuery = (qid: string) => `
SELECT ?item ?ingredientLabel ?parts WHERE {
  ${members(qid)}
  ?item p:P186 ?st . ?st ps:P186 ?ingredient .
  OPTIONAL { ?st pq:P1114 ?parts }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;

type Binding = Record<string, { value: string } | undefined>;
const bindings = (json: unknown): Binding[] => (json as { results: { bindings: Binding[] } }).results.bindings;
const qidOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

function parse(kind: KindId, answers: readonly Answer[]): Item[] {
  const byQid = new Map<string, Item>();
  for (const b of answers.flatMap((a) => bindings(a.items))) {
    if (byQid.has(qidOf(b.item!.value))) continue; // in more than one class read (a perry that is also a cider)
    const qid = qidOf(b.item!.value);
    const classes = (b.classes?.value ?? '').split('|').filter(Boolean);
    byQid.set(qid, {
      qid,
      kind,
      label: b.label!.value,
      aliases: (b.aliases?.value ?? '').split('|').filter(Boolean),
      product: classes.some((c) => PRODUCT_CLASSES.includes(c)),
      iba: classes.includes('Q2536409'),
      cocktailDbId: b.cocktailDb?.value,
      ingredients: [],
    });
  }
  for (const b of answers.flatMap((a) => bindings(a.ingredients))) {
    const item = byQid.get(qidOf(b.item!.value));
    if (!item) continue;
    const name = b.ingredientLabel!.value;
    const parts = b.parts ? Number(b.parts.value) : undefined;
    if (!item.ingredients.some((i) => i.name === name && i.parts === parts)) item.ingredients.push({ name, parts });
  }
  // An item with no English label comes back labelled by its id: nothing to match or read.
  return [...byQid.values()].filter((i) => !/^Q\d+$/.test(i.label));
}

/** Where an item stands against the map: the drink it already is, and the names of it the map lacks. */
function review(item: Item) {
  const names = [item.label, ...item.aliases];
  const hits = new Map<string, Drink>();
  for (const n of names) {
    const d = matchDrink(n);
    if (d) hits.set(n, d);
  }
  const drinks = new Set(hits.values());
  if (drinks.size === 0) return { status: 'new' as const };
  if (drinks.size > 1) {
    // Its names point at more than one drink: Wikidata lumps what the map splits (or the reverse).
    return { status: 'split' as const, drinks: [...drinks], hits };
  }
  const [drink] = drinks;
  const known = new Set([drink.name, ...(drink.aliases ?? [])].map(normalizeName));
  const newNames = names.filter((n) => !hits.has(n) && !known.has(normalizeName(n)));
  // A name already meaning another drink is not a candidate alias: matchDrink would have hit it.
  return { status: 'known' as const, drink, newNames };
}

const fmtIngredients = (i: Item) =>
  i.ingredients.map((g) => (g.parts !== undefined ? `${g.name} ${g.parts}` : g.name)).join(', ');

function report(items: Item[], fetched: string): string {
  const out: string[] = [
    '# Wikidata candidates',
    '',
    `Read ${fetched} from query.wikidata.org (CC0). A list to review, not an import: see docs/drink-sources.md.`,
    '',
  ];
  for (const kind of Object.keys(KINDS) as KindId[]) {
    const ofKind = items.filter((i) => i.kind === kind).sort((a, b) => Number(b.iba) - Number(a.iba) || a.label.localeCompare(b.label));
    if (ofKind.length === 0) continue;
    const reviewed = ofKind.map((item) => ({ item, r: review(item) }));
    const known = reviewed.filter((x) => x.r.status === 'known');
    const split = reviewed.filter((x) => x.r.status === 'split');
    const fresh = reviewed.filter((x) => x.r.status === 'new');
    const styles = fresh.filter((x) => !x.item.product);
    const products = fresh.filter((x) => x.item.product);
    const type = KINDS[kind].type;
    out.push(`## ${kind} (${ofKind.length} items${type ? `; on the map as ${type}` : '; no type on the map yet'})`, '');
    out.push(`${known.length} already on the map, ${split.length} matching more than one drink, ${styles.length} new, ${products.length} new brands or products.`, '');

    const aliasRows = known.flatMap(({ item, r }) => (r.status === 'known' && r.newNames.length ? [`| ${r.drink.name} | ${r.newNames.join('; ')} | ${item.qid} |`] : []));
    if (aliasRows.length) {
      out.push('### Other names for drinks on the map', '', 'Check each means this drink alone before it becomes an alias.', '', '| Drink | Wikidata also calls it | Item |', '|---|---|---|', ...aliasRows, '');
    }
    if (split.length) {
      out.push('### Names that reach more than one drink', '', '| Item | Label | Drinks |', '|---|---|---|');
      for (const { item, r } of split) if (r.status === 'split') out.push(`| ${item.qid} | ${item.label} | ${r.drinks.map((d) => d.name).join('; ')} |`);
      out.push('');
    }
    if (styles.length) {
      out.push('### Not on the map', '', '| Name | Also called | IBA | Ingredients (parts) | Item |', '|---|---|---|---|---|');
      for (const { item } of styles) out.push(`| ${item.label} | ${item.aliases.join('; ')} | ${item.iba ? 'yes' : ''} | ${fmtIngredients(item)} | ${item.qid} |`);
      out.push('');
    }
    if (products.length) {
      out.push('### Brands and products', '', 'A brand is an instance of a style: a candidate alias of a style, not a drink of its own.', '');
      out.push(products.map(({ item }) => `${item.label} (${item.qid})`).join(', '), '');
    }
  }
  return out.join('\n');
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const only = arg('--kind') as KindId | undefined;
  if (only && !(only in KINDS)) throw new Error(`--kind is one of ${Object.keys(KINDS).join(', ')}`);
  const kinds = only ? [only] : (Object.keys(KINDS) as KindId[]);

  const from = arg('--from');
  let raw: Raw;
  if (from) {
    raw = JSON.parse(readFileSync(from, 'utf8')) as Raw;
  } else {
    raw = { fetched: new Date().toISOString().slice(0, 10), kinds: {} };
    for (const kind of kinds) {
      const { classes } = KINDS[kind];
      process.stderr.write(`reading ${kind}…\n`);
      const answers: Answer[] = [];
      for (const qid of classes) answers.push({ items: await sparql(itemsQuery(qid)), ingredients: await sparql(ingredientsQuery(qid)) });
      raw.kinds[kind] = answers;
    }
  }
  const save = arg('--save');
  if (save) writeFileSync(save, JSON.stringify(raw));

  const items = kinds.flatMap((k) => (raw.kinds[k] ? parse(k, raw.kinds[k]!) : []));
  const text = report(items, raw.fetched);
  const out = arg('--out');
  if (out) writeFileSync(out, text);
  else process.stdout.write(text + '\n');
  process.stderr.write(`${items.length} items, ${drinkDatabase.length} drinks on the map\n`);
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : err}\n`);
  process.exit(1);
});
