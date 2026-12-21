import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The interface and the prose are in US spelling (docs/brand.md, Writing the
 * words). A source's own title keeps its spelling, and code names in the
 * copy (`flavours.join`) are not words anyone reads, so both are skipped.
 */
const BRITISH = new RegExp(
  `\\b(?:${[
    'flavours?', 'flavoured', 'flavourless', 'colours?', 'coloured', 'neighbours?', 'favourites?', 'favour',
    'centres?', 'centred', 'metres?', 'kilometres?', 'litres?', 'theatres?',
    'labelled', 'labelling', 'travell(?:ed|ing)', 'cancell(?:ed|ing)', 'modell(?:ed|ing)',
    'towards', 'whilst', 'amongst', 'savoury', 'draught', 'catalogue', 'programme', 'grey', 'aromatised',
    '(?:recogn|organ|real|summar|general|normal|commercial|categor|minim|optim|priorit|emphas|apolog|caramel|personal|custom|stabil)is(?:e|es|ed|ing|ation)',
  ].join('|')})\\b`,
  'gi'
);

const files = (dir: string, ext: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith(ext))
    .map((f) => join(dir, f));

/** A source named as it names itself: a title, or where a claim was found (the New Amsterdam Theatre's playbills). */
const skipped = (line: string) => /\b(?:title|source):/.test(line);
const words = (line: string) => line.replace(/\b\w+(?=\.join\b)|\(\w+: string\[\]\)|\b\w+(?=: \{)/g, '');

describe('US spelling', () => {
  const sources = [...files('src/lib/copy', '.ts'), 'src/lib/palate/discovery-questions.ts', ...files('src/content', '.md')];

  it.each(sources)('%s', (file) => {
    const found = readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, i) => (skipped(line) ? [] : [...words(line).matchAll(BRITISH)].map((m) => `${i + 1}: ${m[0]}`)));
    expect(found).toEqual([]);
  });

  it('catches what it is for', () => {
    expect('a flavour you avoid'.match(BRITISH)).toEqual(['flavour']);
    expect('the centre of the chart, towards crisp'.match(BRITISH)).toEqual(['centre', 'towards']);
    expect('a flavor you avoid, toward crisp, Scotch whisky'.match(BRITISH)).toBeNull();
    expect(words('clashes: (flavours: string[]) => flavours.join(" and ")').match(BRITISH)).toBeNull();
  });
});
