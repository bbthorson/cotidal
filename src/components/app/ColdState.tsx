import type { ComponentProps } from 'react';
import { coldState, compass } from '@/lib/copy';
import { questionsHref } from '@/lib/site-nav';
import type { CardScreen } from './CardScreen';

/**
 * The places of a screen that needs a coordinate, for someone with none: what
 * it is for, signing in to bring one from an account, and the one thing to
 * do, answer the questions. `ColdState` is what goes under it.
 */
export function coldPlaces({
  body = coldState.body,
  onQuiz,
  onSignIn,
  isMember,
}: {
  /** Why a coordinate comes first, where something is waiting on it (a chat's list of drinks). */
  body?: string;
  /** Open the questions in place, on the map (`?quiz=1` is the same, as a link). */
  onQuiz?: () => void;
  onSignIn: () => void;
  isMember: boolean;
}): Pick<ComponentProps<typeof CardScreen>, 'aside' | 'title' | 'line' | 'action'> {
  return {
    aside: isMember ? undefined : { label: coldState.signInCta, onSelect: onSignIn },
    title: coldState.title,
    line: body,
    action: (
      <a
        href={questionsHref}
        onClick={(ev) => {
          if (!onQuiz) return;
          ev.preventDefault();
          onQuiz();
        }}
        className="btn btn-primary w-full"
      >
        {coldState.quizCta}
      </a>
    ),
  };
}

/**
 * What such a screen offers besides the questions: a menu, and rating a
 * drink, as quiet links (docs/design-system.md, The card's places).
 */
export function ColdState({
  onMenu,
  onRate,
  isMember,
}: {
  onMenu?: () => void;
  /** Rate a drink with no coordinate yet: a guest's stays on the device, a member's is saved. */
  onRate: () => void;
  isMember: boolean;
}) {
  return (
    <>
      {onMenu && (
        <button type="button" onClick={onMenu} className="link-go flex">
          {compass.atMenu.homeTitle} &rarr;
        </button>
      )}
      <button type="button" onClick={onRate} className="link-go flex">
        {isMember ? coldState.memberCta : coldState.guestCta} &rarr;
      </button>
      {!isMember && <p className="text-meta text-muted-foreground">{coldState.guestNote}</p>}
    </>
  );
}
