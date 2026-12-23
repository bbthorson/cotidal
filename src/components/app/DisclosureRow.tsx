import type { ReactNode } from 'react';
import { disclosure as copy } from '@/lib/copy';

/**
 * A row that opens in place (docs/design-system.md, One row that opens): what
 * it is, a line on it, and Show or Hide. A native disclosure, so it needs no
 * script. For a page of controls: Connections, a claimed bar's dashboard,
 * resetting your taste.
 */
export function DisclosureRow({
  title,
  note,
  open,
  verbs = { open: copy.show, close: copy.hide },
  children,
  ...rest
}: {
  title: string;
  note?: string;
  open?: boolean;
  /** What opens and shuts it, when Show and Hide are the wrong words. */
  verbs?: { open: string; close: string };
  id?: string;
  'data-testid'?: string;
  children?: ReactNode;
}) {
  return (
    <details open={open || undefined} className="group/row scroll-mt-4 border-b border-border" {...rest}>
      <summary className="summary-plain flex min-h-11 cursor-pointer items-center justify-between gap-4 py-3">
        <span className="min-w-0">
          <span className="block text-ui font-bold text-foreground">{title}</span>
          {note && <span className="mt-0.5 block text-meta leading-snug text-muted-foreground">{note}</span>}
        </span>
        <span className="link-inline shrink-0 text-meta font-bold" aria-hidden="true">
          <span className="group-open/row:hidden">{verbs.open}</span>
          <span className="hidden group-open/row:inline">{verbs.close}</span>
        </span>
      </summary>
      {children}
    </details>
  );
}
