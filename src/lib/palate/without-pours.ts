import type { ElicitationRecord } from '../atproto/elicitation-record';
import type { Palate, PourRecord } from '../atproto/records';
import { drinkOf } from '../drinks/search';
import { flagsOf, type FilterState } from './belief-state';
import { questions } from './discovery-questions';
import { aversionsAfterPour, TAG_STEP, type PalateState } from './palate-state';
import { CENTRE_START, quizStart, replayPours, type Keeping } from './track';

type Aversions = Palate['aversions'];

/** What a pour, or an answer, can change: where you are, what you avoid, and which tags you lean to. */
export interface Moved {
  x: number;
  y: number;
  aversions: Aversions;
  vibeTags: Record<string, number>;
}

/** The options answers chose. The record keeps which one; the question bank, what choosing it means. */
export const optionsTaken = (answers: ElicitationRecord['answers']) =>
  answers.flatMap((a) => (a.generated ? [] : (questions.find((q) => q.id === a.questionId)?.options[a.chosen] ?? [])));

/** What the questions have not settled, whether you avoid it or not. */
export function openAversions(quiz: ElicitationRecord): Aversions {
  const settled: Partial<FilterState> = Object.assign({}, ...optionsTaken(quiz.answers).map(flagsOf));
  return { smoke: settled.dislikesSmoke === undefined, bitter: settled.dislikesBitter === undefined, anise: settled.dislikesAnise === undefined };
}

/** What the latest questions said you avoid. */
export function quizAversions(quiz: ElicitationRecord): Aversions {
  const set: Partial<FilterState> = Object.assign({}, ...optionsTaken(quiz.answers).map(flagsOf));
  return { smoke: !!set.dislikesSmoke, bitter: !!set.dislikesBitter, anise: !!set.dislikesAnise };
}

/**
 * Your taste had the `removed` pours never been logged: the track replayed
 * without them.
 *
 * `null` when it can't be known, or there is nothing to undo: pours from
 * before the latest questions, or a track that doesn't arrive where you are
 * (`replayTrack`). You then stay where you stand, never somewhere guessed.
 * With every pour gone the questions alone say where you are, so there the
 * track need not arrive.
 */
export function withoutPours(
  now: Moved,
  quiz: ElicitationRecord | null,
  /** Every pour, the `removed` ones among them. */
  pours: readonly PourRecord[],
  removed: readonly PourRecord[],
  keeping: Keeping
): { at: { x: number; y: number }; state: PalateState; aversions: Aversions; vibeTags: Record<string, number> } | null {
  const said = quiz ? quizAversions(quiz) : { smoke: false, bitter: false, anise: false };
  const start = quiz ? quizStart(quiz, said) : CENTRE_START;
  const gone = new Set(removed);
  const rest = pours.filter((p) => !gone.has(p));
  const back = quiz !== null && rest.length === 0;
  const undone = replayPours(start, pours, back ? null : now, keeping)?.points.flatMap((p) => (p.pour && gone.has(p.pour) ? [p.pour] : [])) ?? [];
  if (undone.length === 0) return null;

  const after = replayPours(start, rest, null, keeping);
  if (!after) return null;

  // An aversion these pours switched on goes with them, unless the questions or another pour said so too.
  const own = undone.reduce<Aversions>((a, p) => aversionsAfterPour(a, p.deviations ?? []), { smoke: false, bitter: false, anise: false });
  const others = after.points.reduce((a, p) => aversionsAfterPour(a, p.pour?.deviations ?? []), said);
  const keep = (key: keyof Aversions) => now.aversions[key] && (!own[key] || others[key]);

  const vibeTags = { ...now.vibeTags };
  for (const pour of undone) {
    if (pour.rating.hedonic < 7) continue;
    for (const tag of drinkOf(pour.drink)?.tags ?? []) {
      const left = (vibeTags[tag] ?? 0) - TAG_STEP;
      if (left > 0) vibeTags[tag] = left;
      else delete vibeTags[tag];
    }
  }
  // As the track says it: read before the state was rounded to be kept.
  const { x, y } = after.points[after.points.length - 1];
  return { at: { x, y }, state: after.state, aversions: { smoke: keep('smoke'), bitter: keep('bitter'), anise: keep('anise') }, vibeTags };
}
