import { useEffect, useRef } from 'react';
import { matchDrink } from '@/lib/drinks/search';
import { moved } from '@/lib/copy';
import { CardFoot } from './CardScreen';
import type { MovedView } from '@/lib/views/moved-view';

interface MovedProps {
  /** What the rating did to the map (`movedView`). */
  view: MovedView;
  drinkName: string;
  /** "7 of 9" */
  scoreLabel: string;
  /** What it did to your menu: the drink's rank on it now, and a drink that was not on it before. */
  menuChange: { rank: number | null; newcomer: string | null };
  displayName: (name: string) => string;
  onDone: () => void;
  /** Where the pour went: a member's own link, or for a guest the card, opened in place. */
  poursHref: string;
  onPours?: () => void;
}

/**
 * After a pour, in the rating sheet. The payoff of logging, shown every time:
 * how many other drinks rose or fell with it and which most of all, how much
 * of the map it cleared, and what changed on the menu. The map behind draws
 * the same drinks.
 */
export function Moved({ view, drinkName, scoreLabel, menuChange, displayName, onDone, poursHref, onPours }: MovedProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  const drink = matchDrink(drinkName);
  const rows: { name: string; note: string }[] = [];
  // A drink with no place on the map has none on the menu to report.
  if (drink) {
    rows.push({ name: displayName(drink.name), note: menuChange.rank ? moved.rankOnMenu(menuChange.rank) : moved.offMenu });
    if (menuChange.newcomer) rows.push({ name: displayName(menuChange.newcomer), note: moved.newOnMenu });
  }

  return (
    <div data-focus-mode className="flex grow flex-col">
      <div className="pb-6 pt-3">
        <div className="flex flex-col gap-2.5">
          <span className="label-caps text-reveal-muted">
            {moved.eyebrow} · {displayName(drink?.name ?? drinkName)} · {scoreLabel}
          </span>
          <h1 ref={heading} tabIndex={-1} className="font-serif text-hero font-normal italic outline-hidden">
            {view.title}
          </h1>
          <p className="mt-1 font-serif text-prose">{view.body}</p>
          {view.clear && <p className="text-meta text-reveal-muted">{view.clear}</p>}
        </div>

        {rows.length > 0 && (
          <ul className="mt-6 border-t border-reveal-rule">
            {rows.map((row) => (
              <li key={row.name} className="dot-leader border-b border-reveal-hairline py-3">
                <span className="font-serif text-prose font-bold">{row.name}</span>
                <span aria-hidden="true" className="leader leader-reveal" />
                {/* What a reader reads is sentence case in PT Sans; caps are for structure. */}
                <span className="shrink-0 font-body text-meta text-reveal-muted">{row.note}</span>
              </li>
            ))}
          </ul>
        )}
        <a
          href={poursHref}
          onClick={(ev) => {
            if (!onPours) return;
            ev.preventDefault();
            onPours();
          }}
          className="link-caps mt-3 text-reveal-foreground focus-ring-reveal"
        >
          {moved.yours} &rarr;
        </a>
      </div>
      <CardFoot tone="reveal">
        <button type="button" onClick={onDone} className="btn btn-reveal w-full">
          {moved.back}
        </button>
      </CardFoot>
    </div>
  );
}
