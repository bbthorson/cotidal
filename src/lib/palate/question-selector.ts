import { questions, type Question, type QuestionOption } from './discovery-questions';
import {
  flagsOf,
  GRID,
  NOISE_LEVELS,
  TICKS,
  choiceTable,
  probsAt,
  noiseScaleFor,
  optionLocations,
  type BeliefState,
  type FilterState,
} from './belief-state';

// The fixed openers, asked in this order. These two are the only fixed part
// of the quiz; after them every question is chosen by expected information.
export const OPENER_IDS = ['flavor_best', 'flavor_send_back'] as const;

// What resolving one open aversion is worth, in nats. isComplete waits on
// every aversion as well as on both axes, so a question that can settle one
// competes with one that only sharpens the position. Tuned by simulation.
export const AVERSION_WEIGHT = 0.25;

// Grid points carrying less posterior weight than this cannot change the
// answer distribution measurably, and skipping them keeps selection cheap.
const NEGLIGIBLE_WEIGHT = 1e-7;

function resolvedAversions(belief: BeliefState, option: QuestionOption): number {
  return (Object.keys(flagsOf(option)) as (keyof FilterState)[]).filter((k) => belief.filters[k] === null).length;
}

function entropy(p: ArrayLike<number>): number {
  let h = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log(p[i]);
  return h;
}

/**
 * How much a question is expected to tell us, in nats, plus AVERSION_WEIGHT
 * for each open aversion its likely answer would resolve.
 *
 * The information part is the mutual information between the answer and the
 * user's position: how unpredictable the answer is overall, less how
 * unpredictable it would be if we knew where they sat. Both are taken over
 * the belief's posterior (position × noise level), with the response model
 * belief-state scores answers by (`choiceProbs`), so a question is valued
 * by exactly the update its answer will make.
 *
 * Scoring by expected drop in reported variance instead rewards questions
 * whose likely answer agrees with the current belief, which sharpens the
 * reported confidence without sharpening the estimate.
 */
export function expectedGain(belief: BeliefState, question: Question): number {
  const options = optionLocations(question);
  const scale = noiseScaleFor(question);
  const positional = options.some((o) => o.x !== null || o.y !== null);

  const marginal = question.options.map(() => 0);
  let conditional = 0;
  let mass = 0;
  if (positional) {
    // Information about position, not about how noisy the answerer is: at
    // each map point the answer distribution is averaged over noise levels
    // before its entropy is taken.
    const tables = NOISE_LEVELS.map(({ noise }) => choiceTable(options, noise * scale));
    const n = TICKS.length;
    const p = new Float64Array(options.length);
    const at = new Float64Array(options.length);
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        const g = ix * n + iy;
        let weight = 0;
        p.fill(0);
        for (let l = 0; l < tables.length; l++) {
          const w = belief.posterior[l * GRID.length + g];
          if (w < NEGLIGIBLE_WEIGHT) continue;
          probsAt(tables[l], ix, iy, at);
          for (let k = 0; k < p.length; k++) p[k] += w * at[k];
          weight += w;
        }
        if (weight === 0) continue;
        for (let k = 0; k < p.length; k++) {
          marginal[k] += p[k];
          p[k] /= weight;
        }
        conditional += weight * entropy(p);
        mass += weight;
      }
    }
  } else {
    // No position evidence: every user answers alike, as far as the map goes.
    marginal.fill(1 / question.options.length);
    mass = 1;
  }
  for (let k = 0; k < marginal.length; k++) marginal[k] /= mass;
  const information = positional ? Math.max(0, entropy(marginal) - conditional / mass) : 0;

  const aversions = question.options.reduce(
    (sum, o, i) => sum + marginal[i] * resolvedAversions(belief, o),
    0
  );
  return information + AVERSION_WEIGHT * aversions;
}

function bestQuestion(belief: BeliefState, pool: Question[]): Question | null {
  let best: Question | null = null;
  let bestGain = -Infinity;
  // Ties keep bank order, so selection is deterministic.
  for (const q of pool) {
    const gain = expectedGain(belief, q);
    if (gain > bestGain) {
      best = q;
      bestGain = gain;
    }
  }
  return best;
}

/** What can still be asked after these answers: of two questions that stand in for each other, only the one that fits. */
export function askable(belief: BeliefState): Question[] {
  const chosen = new Map(belief.responses.map((r) => [r.questionId, r.chosen]));
  const fits = ({ insteadOf }: Question) => !!insteadOf && chosen.get(insteadOf.after.id) === insteadOf.after.option;
  return questions.filter((q) => {
    if (chosen.has(q.id)) return false;
    if (q.insteadOf) return fits(q) && !chosen.has(q.insteadOf.id);
    return !questions.some((other) => other.insteadOf?.id === q.id && (chosen.has(other.id) || fits(other)));
  });
}

export function selectNextQuestion(belief: BeliefState): Question | null {
  const left = askable(belief);
  const opener = OPENER_IDS[belief.questionCount];
  // The openers in order, then the question expected to settle the most.
  return (opener && left.find((q) => q.id === opener || q.insteadOf?.id === opener)) || bestQuestion(belief, left);
}
