import { expect, test } from 'vitest';
import { isValidHandle } from '@atproto/syntax';
import { asksProducer, brandOf, brandSlug, loggedName, producerBeside, producerOf, producerRef, PRODUCERS } from '../../src/lib/drinks/producers';
import { drinkDatabase } from '../../src/lib/drinks/data';
import { matchDrink } from '../../src/lib/drinks/search';
import { entryFromFields, guestPourRecord, pourRecordToLogOptions, toLogOptions, type PourFields } from '../../src/lib/pours/pour-entry';
import { addMenuLines } from '../../src/lib/drinks/menu-rank';
import { entryFromDraft, entryFromPick } from '../../src/lib/pours/pick-age';
import { buildRecollections } from '../../src/lib/pours/recollections.server';
import { buildPour } from '../../src/lib/pours/pours.server';

const CIDER = 'Austin Eastciders Original Dry Cider';

test('the maker is read from how a drink’s name begins, in any flavour', () => {
  expect(producerOf(CIDER)).toBe('Austin Eastciders');
  expect(producerOf('austin east ciders blood orange')).toBe('Austin Eastciders');
  expect(producerOf("Mike's Hard Lemonade")).toBe('Mike’s Hard Lemonade');
  expect(producerOf('Trulygood')).toBeNull();
  expect(producerOf('Dry Cider')).toBeNull();
  expect(producerOf('')).toBeNull();
});

test('no drink’s own name is taken for a brand, and every producer is one we match', () => {
  for (const d of drinkDatabase) expect(producerOf(d.name), d.name).toBeNull();
  const branded = drinkDatabase.flatMap((d) => (d.aliases ?? []).map(producerOf));
  for (const p of PRODUCERS) expect(branded, p.name).toContain(p.name);
});

test('a domain is one an account could prove, and only a listed name gets one', () => {
  for (const p of PRODUCERS) if (p.domain) expect(isValidHandle(p.domain), p.domain).toBe(true);
  expect(producerRef('austin eastciders')).toEqual({ name: 'austin eastciders', domain: 'austineastciders.com' });
  expect(producerRef('Vizzy')).toEqual({ name: 'Vizzy' });
  expect(producerRef('A Farm Down the Road')).toEqual({ name: 'A Farm Down the Road' });
});

test('asked of what comes in a can or a bottle, not of a cocktail', () => {
  const asks = (name: string) => asksProducer(name, matchDrink(name));
  expect(asks('Negroni')).toBe(false);
  expect(asks('')).toBe(false);
  expect(asks('Dry Cider')).toBe(true);
  expect(asks('White Claw')).toBe(true);
  expect(asks('Something nobody listed')).toBe(true);
});

test('a drink named in chat keeps its brand, and otherwise takes the map’s spelling', () => {
  const logged = (said: string) => loggedName(said, matchDrink(said));
  expect(logged('White Claw')).toBe('White Claw');
  expect(logged('negroni')).toBe('Negroni');
  expect(logged('House Sour')).toBe('House Sour');
});

const fields: PourFields = {
  drinkName: CIDER, producer: ' Austin Eastciders ', isHomePour: true, venue: '', hedonic: 8, deviations: [], cata: [], note: '',
  crosspost: false, shareWithBar: false, baseSpirit: '', glassware: '', garnish: '', intensities: {},
};

test('a guest’s pour and a member’s name the same producer, and it survives signing in', () => {
  const result = entryFromFields(fields, true);
  if ('error' in result) throw new Error(result.error);
  const kept = guestPourRecord(result.entry, { slug: 'cider-off-dry', at: null, createdAt: '2026-12-25T20:00:00.000Z' });
  for (const options of [toLogOptions(result.entry), pourRecordToLogOptions(kept)]) {
    const built = buildPour(options);
    if (!built.ok) throw new Error(built.error);
    expect(built.pour.record.drink).toMatchObject({ name: CIDER, slug: 'cider-off-dry', producer: { name: 'Austin Eastciders', domain: 'austineastciders.com' } });
    expect(kept.drink.producer).toEqual(built.pour.record.drink.producer);
  }
});

test('every brand has an address of its own that reads back', () => {
  for (const d of drinkDatabase) {
    for (const alias of (d.aliases ?? []).filter((a) => producerOf(a) !== null)) expect(brandOf(brandSlug(alias), d), alias).toBe(alias);
  }
});

test('one tap keeps the brand and its maker, as a pour or from memory; a drink with no brand names nobody', () => {
  const whiteClaw = { name: 'White Claw', slug: 'hard-seltzer', producer: { name: 'White Claw', domain: 'whiteclaw.com' } };
  for (const entry of [entryFromDraft({ drink: 'White Claw' }, 7), entryFromPick({ drink: 'White Claw', atHome: true, pickedAt: '2026-12-25T20:00:00.000Z' }, 7)]) {
    const built = buildPour(toLogOptions(entry));
    expect(built.ok && built.pour.record.drink).toEqual(whiteClaw);
  }
  const memories = buildRecollections({ ratings: [{ drinkName: 'White Claw', hedonic: 7 }, { drinkName: 'Negroni', hedonic: 7 }] });
  expect(memories.ok && memories.records.map((r) => r.drink)).toEqual([whiteClaw, { name: 'Negroni', slug: 'negroni' }]);
  expect(entryFromDraft({ drink: 'Negroni' }, 7)).not.toHaveProperty('producer');
});

test('a bar’s line keeps the brand printed on it, and is still the kind of drink it is', () => {
  const [claw, negroni] = addMenuLines([], 'White Claw $7\nNegroni $14', {});
  expect(claw).toMatchObject({ printed: 'White Claw', price: '$7', drink: { name: 'Hard Seltzer' } });
  expect(negroni).not.toHaveProperty('printed');
});

test('nothing left in the field, nothing in the record', () => {
  const result = entryFromFields({ ...fields, producer: '  ' }, true);
  if ('error' in result) throw new Error(result.error);
  expect(toLogOptions(result.entry)).not.toHaveProperty('producer');
  const built = buildPour({ drinkName: CIDER, rating: 5, isHomePour: true });
  expect(built.ok && built.pour.record.drink.producer).toBeUndefined();
});

test('the log says the maker only when the drink’s name does not', () => {
  const producer = { name: 'Austin Eastciders' };
  expect(producerBeside({ name: CIDER, producer }, CIDER)).toBeNull();
  expect(producerBeside({ name: 'Blood Orange', producer }, 'Blood Orange')).toBe('Austin Eastciders');
  expect(producerBeside({ name: 'Negroni' }, 'Negroni')).toBeNull();
});
