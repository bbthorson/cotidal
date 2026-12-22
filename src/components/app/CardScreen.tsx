import type { ComponentProps, ReactNode } from 'react';
import { ScreenHeader } from './ui';

/** The way back to what the card held before: the first line of whatever was opened. */
export function BackLink({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground">
      &larr; {label}
    </button>
  );
}

/**
 * Anything opened over where to next on `/` (a bar, a drink, a region): the
 * way back, the title once, then what it holds. The map above it and the
 * search are `MapScreen`'s and `Explore`'s, so an opened screen says only
 * what it is about (docs/design-system.md, One kind of page).
 */
export function CardScreen({
  back,
  title,
  gloss,
  lede,
  header,
  className,
  children,
}: Pick<ComponentProps<typeof ScreenHeader>, 'title' | 'gloss' | 'lede'> & {
  back: ComponentProps<typeof BackLink>;
  /** Under the title and part of it: a drink's coordinate and region. */
  header?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="pt-1">
        <BackLink {...back} />
        <ScreenHeader title={title} gloss={gloss} lede={lede}>
          {header}
        </ScreenHeader>
      </div>
      {children}
    </div>
  );
}
