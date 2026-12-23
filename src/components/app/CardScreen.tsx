import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { ScreenHeader } from './ui';

const lineLink =
  // The line is shorter than a finger, so the target reaches past it, mostly down over the title, which takes no taps.
  'link-quiet relative flex min-h-0 h-6 after:absolute after:-inset-x-2 after:-top-1 after:-bottom-4 disabled:invisible';

/** The way out, at the left of the card's first line: it names where it goes. */
export interface WayOut {
  label: string;
  onBack: () => void;
  /** For a screen reader, where the words alone don't say which back. */
  describe?: string;
  disabled?: boolean;
}

/** The one quiet thing at the right of the same line: skip, or somewhere else to go. */
export type Aside = { label: string; describe?: string; testId?: string; disabled?: boolean } & (
  | { onSelect: () => void; href?: undefined }
  | { href: string; onSelect?: undefined }
);

/**
 * The card's first line, on every screen of `/`: the way out at the left, one
 * quiet thing at the right, and between them only the questions' count. It
 * keeps its height with nothing in it, so the title under it never moves.
 */
export function CardLine({ back, aside, className, children }: { back?: WayOut; aside?: Aside; className?: string; children?: ReactNode }) {
  return (
    <div data-card-line className={cn('flex h-6 items-center justify-between gap-4', className)}>
      {back ? (
        <button type="button" onClick={back.onBack} disabled={back.disabled} aria-label={back.describe} data-way-out className={cn(lineLink, 'min-w-0')}>
          <span className="truncate">&larr; {back.label}</span>
        </button>
      ) : (
        !children && <span />
      )}
      {children}
      {aside &&
        (aside.onSelect ? (
          <button type="button" onClick={aside.onSelect} disabled={aside.disabled} aria-label={aside.describe} data-testid={aside.testId} className={cn(lineLink, 'shrink-0')}>
            {aside.label}
          </button>
        ) : (
          <a href={aside.href} aria-label={aside.describe} data-testid={aside.testId} className={cn(lineLink, 'shrink-0')}>
            {aside.label}
          </a>
        ))}
    </div>
  );
}

/**
 * The foot of the card, where a screen's one main button is: pinned to the
 * bottom of the screen (of the panel, from `lg`), so it neither moves nor
 * scrolls away (`.card-foot`, globals.css). The last thing in the card.
 */
export function CardFoot({ tone = 'card', children }: { tone?: 'card' | 'reveal'; children: ReactNode }) {
  return (
    <div data-testid="card-foot" className={cn('card-foot border-t', tone === 'reveal' ? 'border-reveal-rule bg-reveal' : 'border-foreground bg-card')}>
      {children}
    </div>
  );
}

/**
 * What goes under every screen's title on `/`, whichever screen it is: the
 * search and the coordinates over a list, and anything gone wrong with the
 * account. `Explore` says what; `CardScreen` says where.
 */
export const CardFind = createContext<ReactNode>(null);

/**
 * Every screen the card holds on `/`: the first line, the title and at most
 * one line under it, the search and the coordinates, what the screen is about,
 * and its one main button, each
 * in its own place (docs/design-system.md, The card's places). A screen fills
 * the places; it never lays them out (`tests/card-places.spec.ts`).
 */
export function CardScreen({
  back,
  aside,
  title,
  line,
  titleRef,
  header,
  action,
  children,
}: Pick<ComponentProps<typeof ScreenHeader>, 'title' | 'line' | 'titleRef'> & {
  back?: WayOut;
  aside?: Aside;
  /** Under the title and part of it: a drink's coordinate and region. */
  header?: ReactNode;
  /** The screen's one main button, and at most a word on it. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const find = useContext(CardFind);
  return (
    <div className="flex grow flex-col">
      <CardLine back={back} aside={aside} className="mt-1.5" />
      <ScreenHeader title={title} line={line} titleRef={titleRef}>
        {header}
      </ScreenHeader>
      {find && <div className="pb-4">{find}</div>}
      <div className={cn('flex grow flex-col', action && 'pb-6')}>{children}</div>
      {action && <CardFoot>{action}</CardFoot>}
    </div>
  );
}
