import type { ElicitationRecord } from '../atproto/elicitation-record';
import type { Palate, PourRecord } from '../atproto/records';
import { drinkOf } from '../drinks/search';
import { flagsOf, type FilterState } from './belief-state';
import { questions } from './discovery-questions';
import { aversionsAfterPour, TAG_STEP, type PalateState } from './palate-state';
import { CENTRE_START, quizStart, replayPours, type Keeping } from './track';

type Aversions = Palate['aversions'];

/** What a removed pour can have changed: where you are, what you avoid, and which tags you lean to. */
interface Moved {
  x: number;
  y: number;
  aversions: Aversions;
  vibeTags: Record<string, number>;
}

/** What the latest questions said you avoid. The record keeps which option was chosen; the question bank, what choosing it means. */
export function quizAversions(quiz: ElicitationRecord): Aversions {
  const set: Partial<FilterState> = {};
  for (const answer of quiz.answers) {
    const option = answer.generated ? undefined : questions.find((q) => q.id === answer.questionId)?.options[answer.chosen];
    if (option) Object.assign(set, flagsOf(option));
  }
  return { smoke: !!set.dislikesSmoke, bitter: !!set.dislikesBitter, anise: !!set.dislikesAnise };
}

/**
 * Your taste had `pour` never been logged: the track replayed without it.
 *
 * `null` when it can't be known, or there is nothing to undo: a pour from
 * before the latest questions, or a track that doesn't arrive where you are
 * (`replayTrack`). You then stay where you stand, never somewhere guessed.
 */
export function withoutPour(
  now: Moved,
  quiz: ElicitationRecord | null,
  /** Every pour, `pour` itself among them. */
  pours: readonly PourRecord[],
  pour: PourRecord,
  keeping: Keeping
): { at: { x: number; y: number }; state: PalateState; aversions: Aversions; vibeTags: Record<string, number> } | null {
  const said = quiz ? quizAversions(quiz) : { smoke: false, bitter: false, anise: false };
  const start = quiz ? quizStart(quiz, said) : CENTRE_START;
  const track = replayPours(start, pours, now, keeping)?.points;
  if (!track?.some((p) => p.pour === pour)) return null;

  const rest = pours.filter((p) => p !== pour);
  const after = replayPours(start, rest, null, keeping);
  if (!after) return null;

  // An aversion this pour switched on goes with it, unless the questions or another pour said so too.
  const own = aversionsAfterPour({ smoke: false, bitter: false, anise: false }, pour.deviations ?? []);
  const others = after.points.reduce((a, p) => aversionsAfterPour(a, p.pour?.deviations ?? []), said);
  const keep = (key: keyof Aversions) => now.aversions[key] && (!own[key] || others[key]);

  const vibeTags = { ...now.vibeTags };
  if (pour.rating.hedonic >= 7) {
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
