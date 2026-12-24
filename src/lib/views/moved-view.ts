import { answered, moved, recollection } from '@/lib/copy';
import { matchDrink } from '@/lib/drinks/search';
import type { AnswersEffect } from '@/lib/palate/answers-effect';
import type { RatingEffect } from '@/lib/palate/rating-effect';
import { DISLIKED_AT, LIKED_AT } from '@/lib/palate/scoring';

/** How many of the drinks that moved are named. */
export const NAMED_MOVED = 3;

export interface MovedView {
  title: string;
  /** Liked, yet the ground fell, or the reverse: why. */
  why?: string | null;
  /** Why, and which most of all. */
  body: string;
  /** How much of the map the rating cleared, when it cleared any. */
  clear: string | null;
}

/** Pure view model for what a rating did (`Moved`), from the ground before and after it (`ratingEffect`). */
export function movedView(effect: RatingEffect | null, drinkName: string, hedonic: number, name: (n: string) => string): MovedView {
  const clear = effect && effect.clear.after > effect.clear.before ? moved.clear(effect.clear.after, effect.clear.before) : null;
  if (!effect || effect.way === 'unread') {
    return { title: moved.plainTitle, body: matchDrink(drinkName) ? moved.unread : moved.unlisted(drinkName), clear };
  }
  if (effect.way === 'held') return { title: moved.heldTitle, body: moved.held, clear };
  // Without a reason, this reads as a mistake.
  const why =
    effect.way === 'fell' && hedonic >= LIKED_AT ? moved.hadHigher : effect.way === 'rose' && hedonic <= DISLIKED_AT ? moved.hadLower : null;
  const most = moved.mostOfAll(effect.drinks.slice(0, NAMED_MOVED).map((d) => name(d.name)));
  return { title: moved.title(effect.drinks.length, effect.way), why, body: why ? `${why} ${most}` : most, clear };
}

/** The same in brief, for a drink rated from memory on its card. */
export function rememberedLine(effect: RatingEffect | null, drinkName: string, hedonic: number, name: (n: string) => string): string {
  if (!effect || effect.way === 'unread') return `${recollection.noted} ${recollection.again}`;
  const { title, why, body, clear } = movedView(effect, drinkName, hedonic, name);
  return [recollection.noted, effect.way === 'held' ? body : `${title}.`, why, clear, recollection.again].filter(Boolean).join(' ');
}

/** What more answers did (`answersEffect`): how many drinks rose, which most of all, and how many fell. */
export function answersView({ rose, fell }: AnswersEffect, name: (n: string) => string): { title: string; body: string } {
  if (rose.length === 0 && fell.length === 0) return { title: moved.heldTitle, body: answered.held };
  const [first, way, rest] = rose.length > 0 ? [rose, 'rose' as const, fell] : [fell, 'fell' as const, []];
  const most = answered.mostOfAll(first.slice(0, NAMED_MOVED).map((d) => name(d.name)));
  return { title: moved.title(first.length, way), body: rest.length > 0 ? `${most} ${moved.title(rest.length, 'fell')}.` : most };
}
