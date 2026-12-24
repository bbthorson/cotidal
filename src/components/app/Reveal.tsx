import { useEffect, useRef } from 'react';
import { quadrantFor } from '@/lib/map/coordinates';
import { formatAxis } from '@/lib/map/coordinates';
import { reveal } from '@/lib/copy';
import { CardFoot } from './CardScreen';

interface RevealProps {
  x: number;
  y: number;
  /** The screen's one main button: on to what they came for, or the map. */
  main: { label: string; onSelect: () => void };
  /** A menu instead, for someone with one in hand. */
  also: { label: string; onSelect: () => void } | null;
  onRetake: () => void;
  /** Leaving waits for the save. */
  busy: boolean;
  note?: string;
}

/**
 * The reveal, in the card on the reveal's ink ground: the region's name, its
 * gloss and where you landed, while the point settles on the map behind it
 * (`PalateMap`'s `points`, drawn by `Questions.tsx`) — the warm secret read
 * differently from the paper instrument around it.
 */
export function Reveal({ x, y, main, also, onRetake, busy, note }: RevealProps) {
  const region = quadrantFor(x, y);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to the region name so a screen reader announces the reveal.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="flex grow flex-col">
      <div className="pb-6 pt-3">
        <div className="flex flex-col gap-2.5">
          <span className="label-caps text-reveal-muted">{reveal.eyebrow}</span>
          <h1 ref={heading} tabIndex={-1} className="font-serif text-region font-normal italic outline-hidden">
            {region.name}.
          </h1>
          <p className="mt-1.5 font-serif text-plate leading-normal">{region.gloss}</p>
        </div>

        <div className="mt-4 flex justify-between border-y border-reveal-rule py-2 label-caps text-reveal-muted">
          <span>{formatAxis(x, 'x')}</span>
          <span>{formatAxis(y, 'y')}</span>
        </div>

        {note && <p role="alert" className="mt-3 text-meta">{note}</p>}
        <div className="flex flex-col items-start gap-1 pt-3">
          {also && (
            <button type="button" onClick={also.onSelect} disabled={busy} className="link-caps flex min-h-11 items-center text-reveal-foreground focus-ring-reveal">
              {also.label}
            </button>
          )}
          <button
            type="button"
            onClick={onRetake}
            disabled={busy}
            className="link-caps text-reveal-muted transition-colors hover:text-reveal-foreground focus-ring-reveal"
          >
            {reveal.retake}
          </button>
        </div>
      </div>
      <CardFoot tone="reveal">
        <button type="button" onClick={main.onSelect} disabled={busy} className="btn btn-reveal w-full">
          {main.label}
        </button>
      </CardFoot>
    </div>
  );
}
