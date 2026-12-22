import type { RecollectionRecord } from '@/lib/atproto/records';
import { pour, recollection } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import { recollectionRows } from '@/lib/views/pours-view';
import { DrinkRow } from './DrinkRow';
import { SectionTitle } from './ui';

/**
 * What you have rated from memory, under your pours and apart from them:
 * each drink once, as you last said. Nothing when there is none.
 */
export function Recollections({ recollections, register }: { recollections: readonly RecollectionRecord[]; register: Register }) {
  if (recollections.length === 0) return null;
  return (
    <section data-testid="recollections" className="mt-8">
      <SectionTitle as="h3">{recollection.listTitle}</SectionTitle>
      <p className="mt-2 text-meta text-muted-foreground">{recollection.listNote}</p>
      <ul>
        {recollectionRows(recollections, register).map((r) => (
          <DrinkRow key={r.key} title={r.title} href={r.href} figure={pour.scoreOf(r.hedonic)} note={pour.hedonic[r.hedonic - 1]} />
        ))}
      </ul>
    </section>
  );
}
