import type { ReactNode } from 'react';
import type { Comparison as ComparisonData } from '@/lib/palate/compare';
import { compare as copy, publicMap } from '@/lib/copy';
import type { Drink } from '@/lib/drinks/data';
import { TOP } from '@/lib/palate/overlap';
import { DrinkRow } from './DrinkRow';
import { Readout, SectionTitle } from './ui';

/**
 * A drink, a person or a region against a taste, said the same way (`compareWith`,
 * docs/design-system.md, One comparison): how far and which way from the
 * taste's nearest hill, whether it is reached for, and the ratings behind
 * that. A person adds where the two part, as rows — each a drink, opened as
 * any drink is.
 */
export function Comparison({
  comparison: c,
  whose,
  who,
  other,
  reason,
  pair,
  name = (n) => n,
}: {
  comparison: ComparisonData;
  /** "your", or "@alice’s". */
  whose: string;
  /** "you", or "@alice". */
  who: string;
  /** A person's: who they are, as `who` is said ("@bob", or "you"). */
  other?: string;
  /** A drink's: what put it where it stands (`chart.reason` or `publicMap.reason`). */
  reason?: string | null;
  /** A person's: where the two part, as `DrinkRow` props for each drink (its title, and a link or a tap). */
  pair?: (drink: Drink) => { title: ReactNode; href?: string; onSelect?: () => void };
  /** A drink's printed name (`titleOf`). */
  name?: (drinkName: string) => string;
}) {
  const them = other ?? publicMap.them.toLowerCase();
  const parts = c.overlap
    ? [
        { label: publicMap.onlyLabel(capital(who), them), drink: c.overlap.firstOnly },
        { label: publicMap.onlyLabel(capital(them), who), drink: c.overlap.secondOnly },
        { label: publicMap.bothLabel, drink: c.overlap.shared },
      ].flatMap(({ label, drink }) => (drink ? [{ label, drink }] : []))
    : [];
  const rated = c.behind.map((b) => ({ ...b, name: name(b.name) }));
  const said = {
    drink: () => ({ reach: copy.drinkReach(who, c.reach), behind: reason }),
    person: () => ({ reach: publicMap.inCommon(c.inCommon ?? 0, TOP), behind: copy.personBehind(whose, rated) }),
    region: () => ({ reach: copy.regionReach(c.inCommon ?? 0, TOP), behind: copy.regionBehind(rated) }),
  };
  const { reach, behind } = said[c.kind]();
  return (
    <section data-testid="comparison" data-kind={c.kind} className="card-section">
      <SectionTitle as="h2">{copy.title(whose)}</SectionTitle>
      <Readout
        className="border-t-0"
        cells={[
          { label: copy.fromLabel, value: c.distance, figure: true },
          { label: copy.wayLabel, value: c.words },
        ]}
      />
      <p className="mt-3 font-serif text-ui italic text-secondary">{reach}</p>
      {behind && <p className="mt-1 text-meta text-muted-foreground">{behind}</p>}
      {parts.length > 0 && pair && (
        <ul className="mt-4 border-t border-border">
          {parts.map(({ label, drink }) => (
            <DrinkRow key={label} {...pair(drink)} note={label} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The same place for a reader with no taste to compare: what it will say, once there is one. */
export function NoComparison({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <section data-testid={testId} className="card-section">
      <SectionTitle>{copy.title(copy.yours)}</SectionTitle>
      <p className="text-ui text-muted-foreground">{children}</p>
    </section>
  );
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
