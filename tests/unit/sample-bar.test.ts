import { expect, test } from 'vitest';
import { SAMPLE_BAR_RECORDS } from '@/lib/atproto/sample-bar';
import { compass } from '@/lib/copy';
import { needsReading } from '@/lib/drinks/house-drink';
import { addMenuLines, publishedMenuLines, rankMenu } from '@/lib/drinks/menu-rank';
import { quadrantFor } from '@/lib/map/coordinates';
import { nextStep } from '@/lib/palate/question-step';
import { quizStart } from '@/lib/palate/track';

/**
 * The made-up bar's menu, which How it works opens on: hard to read on paper,
 * and placed as our own code places it, so what is said of it stays true.
 */
const menu = Object.values(SAMPLE_BAR_RECORDS)[1] as { sections: { name: string; items: { drink: { name: string }; description: string }[] }[] };
const lines = publishedMenuLines(menu.sections.map((s) => ({ name: s.name, items: s.items.map((i) => ({ name: i.drink.name, description: i.description })) })));
const items = addMenuLines([], lines.join('\n'), {});
const apart = (a: string, b: string) => {
  const [p, q] = [a, b].map((name) => items.find((i) => i.label === name)!.house!);
  return Math.hypot(p.x - q.x, p.y - q.y);
};
const pairs = items.flatMap((a, i) => items.slice(i + 1).map((b) => ({ names: [a.label, b.label], apart: apart(a.label, b.label) }))).sort((a, b) => a.apart - b.apart);

test('every drink is its own, placed from ingredients we know, two in each quarter of the map', () => {
  expect(items).toHaveLength(8);
  const quarters = new Map<string, number>();
  for (const item of items) {
    expect(item.drink, item.label).toBeNull();
    expect(item.house?.estimate?.from, item.label).toBe('ingredients');
    // Nothing on it is sent to a model to read.
    expect(needsReading(item), item.label).toBe(false);
    const { id } = quadrantFor(item.house!.x, item.house!.y);
    quarters.set(id, (quarters.get(id) ?? 0) + 1);
  }
  expect([...quarters.values()]).toEqual([2, 2, 2, 2]);
});

test('whatever two answers are given, the first guess is from the quarter they reached for, with nothing in it they sent back', () => {
  const best = nextStep([], 0, true)!.question!;
  best.options.forEach((reached, option) => {
    const given = [{ questionId: best.id, option }];
    const back = nextStep(given, 0, true)!.question!;
    back.options.forEach((sent, i) => {
      // Creamy and juicy, and not syrupy, is a contradiction the menu needn't settle.
      if (sent.text === 'Syrupy' && option < 2) return;
      const { profile, answers } = nextStep([...given, { questionId: back.id, option: i }], 0, true)!.result!;
      const [top] = rankMenu(items, profile, [], null, quizStart(answers!));
      const said = `${reached.text}, not ${sent.text}: ${top.drink.name}`;
      expect(top.cautions, said).toEqual([]);
      // The plates are laid out as the map is.
      expect([top.drink.x > 0, top.drink.y > 0], said).toEqual([option % 2 === 1, option < 2]);
    });
  });
});

test('its names and ingredients mislead: two alike in name are far apart, and two with nothing alike the closest', () => {
  // What the first guess says of them (`sampleSurprise`).
  const [quiet, small] = ['Quiet Hours', 'Small Hours'].map((name) => items.find((i) => i.label === name)!.house!);
  expect(compass.atMenu.guess.sampleSurprise).toMatch(/Quiet Hours is bitter and savory.*Small Hours is close to dessert/);
  expect(quiet.isBitter).toBe(true);
  expect(quiet.y).toBeLessThan(-5);
  expect(small.y).toBeGreaterThan(5);
  // More than half the map apart, on a map 20 points wide.
  expect(apart('Quiet Hours', 'Small Hours')).toBeGreaterThan(10);
  expect(new Set(pairs[0].names)).toEqual(new Set(['Low Tide', 'Tomato Season']));
  // One spirit, three quarters.
  const mezcal = items.filter((i) => i.description?.startsWith('Mezcal')).map((i) => quadrantFor(i.house!.x, i.house!.y).id);
  expect(new Set(mezcal).size).toBe(3);
});
