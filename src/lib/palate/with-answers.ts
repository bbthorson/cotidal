import type { ElicitationRecord } from '../atproto/elicitation-record';
import type { Palate, PourRecord } from '../atproto/records';
import { flagsOf, MIN_QUESTIONS } from './belief-state';
import type { PalateState } from './palate-state';
import { quizStart, replayPours, type Keeping } from './track';
import { optionsTaken, quizAversions, type Moved } from './without-pours';

/**
 * From when drinks you rated count on top of your answers (`since` on the
 * record): when your first ones were given, or from your first pour if you
 * rated drinks before answering anything. Nothing rated is left behind by
 * answering more.
 */
export function sinceFor(before: ElicitationRecord | null, pours: readonly PourRecord[]): string | undefined {
  if (before) return before.since ?? before.createdAt;
  if (pours.length === 0) return undefined;
  return new Date(Math.min(...pours.map((p) => Date.parse(p.createdAt))) - 1).toISOString();
}

/** Whether these answers are a first guess's: too few to have placed anyone (`GUESS_QUESTIONS`). */
export const isFirstGuess = (quiz: ElicitationRecord | null): boolean => !!quiz && quiz.answers.length < MIN_QUESTIONS;

/**
 * Your taste with more questions answered. `quiz` holds every answer, the
 * `before` ones among them, so where you start is worked out from them all;
 * your pours are then replayed from there, as the track replays them. What the
 * new answers say you avoid is the latest word on it; the rest stays as it is.
 */
export function withAnswers(
  now: Moved | null,
  quiz: ElicitationRecord,
  before: ElicitationRecord | null,
  pours: readonly PourRecord[],
  keeping: Keeping
): { at: { x: number; y: number }; state: PalateState; aversions: Palate['aversions']; vibeTags: Record<string, number> } {
  const said = quizAversions(quiz);
  // With nowhere it has to arrive, a replay always answers.
  const { points, state } = replayPours(quizStart(quiz, said), pours, null, keeping)!;
  const { x, y } = points[points.length - 1];

  const had = new Set(now ? before?.answers.map((a) => a.questionId) : []);
  const fresh = optionsTaken(quiz.answers.filter((a) => !had.has(a.questionId)));
  const aversions = { ...(now?.aversions ?? { smoke: false, bitter: false, anise: false }) };
  const vibeTags = { ...now?.vibeTags };
  for (const option of fresh) {
    const { dislikesSmoke, dislikesBitter, dislikesAnise } = flagsOf(option);
    aversions.smoke = dislikesSmoke ?? aversions.smoke;
    aversions.bitter = dislikesBitter ?? aversions.bitter;
    aversions.anise = dislikesAnise ?? aversions.anise;
    for (const tag of option.vibeTags ?? []) vibeTags[tag] = (vibeTags[tag] ?? 0) + 1;
  }
  return { at: { x, y }, state, aversions, vibeTags };
}
