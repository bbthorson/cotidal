import type { RecollectionRecord } from '@/lib/atproto/records';
import { pour, recollection } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import { recollectionRows } from '@/lib/views/pours-view';
import { DrinkRow } from './DrinkRow';
import { RemoveRow, type Removal } from './RemoveRow';
import { SectionTitle } from './ui';

/**
 * What you have rated from memory, under your pours and apart from them:
 * each drink once, as you last said. Nothing when there is none.
 */
export function Recollections({ as, recollections, register, removal }: { as: 'h2' | 'h3'; recollections: readonly RecollectionRecord[]; register: Register; removal: Removal }) {
  if (recollections.length === 0) return null;
  return (
    <section data-testid="recollections" className="card-section">
      <SectionTitle as={as}>{recollection.listTitle}</SectionTitle>
      <p className="text-meta text-muted-foreground">{recollection.listNote}</p>
      <ul>
        {recollectionRows(recollections, register).map((r) => (
          <DrinkRow
            key={r.key}
            title={r.title}
            href={r.href}
            figure={pour.scoreOf(r.hedonic)}
            note={pour.hedonic[r.hedonic - 1]}
            foot={
              <RemoveRow
                label={recollection.remove.label(r.title)}
                body={recollection.remove[removal.from]}
                cta={recollection.remove.cta}
                how={removal.from === 'account' ? { action: removal.action, fields: { memory: r.key } } : { onRemove: () => removal.onForget(r.key) }}
              />
            }
          />
        ))}
      </ul>
    </section>
  );
}
