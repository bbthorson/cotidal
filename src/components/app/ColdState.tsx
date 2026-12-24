import type { ComponentProps } from 'react';
import { coldState, compass, explore } from '@/lib/copy';
import { QuestionsLink } from './QuestionsLink';
import type { CardScreen } from './CardScreen';

/**
 * The places of a screen that needs a coordinate, for someone with none: what
 * it is for, and the one thing to do, answer the questions (signing in to bring
 * one from an account is in the app bar). `ColdState` is what goes under it.
 */
export function coldPlaces({
  body = coldState.body,
}: {
  /** Why a coordinate comes first, where something is waiting on it (a chat's list of drinks). */
  body?: string;
} = {}): Pick<ComponentProps<typeof CardScreen>, 'title' | 'line' | 'action'> {
  return {
    title: coldState.title,
    line: body,
    action: (
      <QuestionsLink className="btn btn-primary w-full">
        {coldState.quizCta}
      </QuestionsLink>
    ),
  };
}

/**
 * What such a screen offers besides the questions: a menu, and rating a
 * drink, as quiet links (docs/design-system.md, The card's places).
 */
export function ColdState({
  lastBar,
  onMenu,
  onRate,
  onPours,
  isMember,
}: {
  /** The bar last open, to go back to its menu. */
  lastBar?: { name: string; onOpen: () => void };
  onMenu?: () => void;
  /** Rate a drink with no coordinate yet: a guest's stays on the device, a member's is saved. */
  onRate: () => void;
  /** A guest's pours, when they have some and started the questions over without finishing. */
  onPours?: () => void;
  isMember: boolean;
}) {
  return (
    <>
      {lastBar && (
        <button type="button" onClick={lastBar.onOpen} className="link-go flex">
          {lastBar.name} &rarr;
        </button>
      )}
      {onMenu && (
        <button type="button" onClick={onMenu} className="link-go flex">
          {compass.atMenu.start} &rarr;
        </button>
      )}
      <button type="button" onClick={onRate} className="link-go flex">
        {isMember ? coldState.memberCta : coldState.guestCta} &rarr;
      </button>
      {onPours && (
        <button type="button" onClick={onPours} className="link-go flex">
          {explore.yoursTitle} &rarr;
        </button>
      )}
      {!isMember && <p className="text-meta text-muted-foreground">{coldState.guestNote}</p>}
    </>
  );
}
