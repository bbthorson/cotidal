import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { practiceRepository } from '../practice/repository';
import { TID } from '@atproto/common-web';
import { SAMPLE_PEOPLE } from '@/lib/atproto/sample-people';
import { getLatestElicitation, publishElicitation, publishMoreAnswers } from '@/lib/atproto/elicitation-repo';
import { getPalateProfile, publishPalateProfile } from '@/lib/atproto/palate-repo';
import { getKeptPours } from '@/lib/atproto/pour-repo';
import { answerQuestion, beliefToProfile, createInitialBelief, MAX_QUESTIONS, MIN_QUESTIONS } from '@/lib/palate/belief-state';
import { questions } from '@/lib/palate/discovery-questions';
import { toElicitationRecord } from '@/lib/palate/elicitation';
import { quizStart, replayTrack } from '@/lib/palate/track';
import { quizAversions } from '@/lib/palate/without-pours';
import { isFirstGuess, sinceFor, withAnswers } from '@/lib/palate/with-answers';
import { logPour, sessionStore } from '@/lib/pours/pours.server';
import { toLogOptions, type PourEntry } from '@/lib/pours/pour-entry';
import { GUESS_QUESTIONS, MORE_QUESTIONS, nextStep, type GivenAnswer } from '@/lib/palate/question-step';
import type { PourRecord } from '@/lib/atproto/records';

/** More answers add to a taste: where they put you is where answering them all first, then rating the same drinks, would have. */

const at = (day: number) => new Date(Date.parse('2026-11-10T20:00:00.000Z') + day * 86_400_000).toISOString();
/** Any questions but the openers, one of which stands in for another. */
const bank = questions.filter((q) => !q.id.startsWith('flavor_send_back') && q.id !== 'flavor_best');
const quizOf = (count: number, createdAt: string) => {
  let belief = createInitialBelief();
  for (const q of bank.slice(0, count)) belief = answerQuestion(belief, q, q.options[0]);
  return { record: toElicitationRecord(belief.responses, createdAt)!, profile: beliefToProfile(belief) };
};
const entry = (drinkName: string, hedonic: number, deviations: PourEntry['deviations'] = []): PourEntry => ({
  drinkName, hedonic, isHomePour: true, venue: '', deviations, note: '', crosspost: false,
});

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('a member who answers more', () => {
  async function rated(first: number, answerMore: number | null) {
    const person = SAMPLE_PEOPLE['quiet.test'];
    const repository = practiceRepository(person);
    const session = {
      did: person.did,
      getTokenInfo: async () => ({ scope: 'atproto' }),
      fetchHandler: (path: string, init?: RequestInit) => repository.fetch(path, init),
    } as unknown as OAuthSession;
    vi.setSystemTime(at(0));
    const quiz = quizOf(first, at(0));
    await publishElicitation(session, quiz.record);
    await publishPalateProfile(session, quiz.profile);
    for (const [i, e] of [entry('Negroni', 9), entry('Penicillin', 2, ['too-smoky']), entry('Daiquiri', 7)].entries()) {
      vi.setSystemTime(at(i + 1));
      expect(await logPour(sessionStore(session), toLogOptions(e), { appUrl: 'https://cotidal.example' })).toMatchObject({ ok: true });
    }
    if (answerMore) {
      vi.setSystemTime(at(9));
      // What the browser had is not all of it: the account decides from when drinks count.
      const more = { ...quizOf(answerMore, at(9)).record, since: at(3) };
      const key = TID.nextStr();
      await publishMoreAnswers(session, more, key);
      // Sent again after a lost acknowledgement, it changes nothing.
      await publishMoreAnswers(session, more, key);
    }
    return { session, palate: (await getPalateProfile(session))! };
  }

  it('is where answering them all at the start would have put them', async () => {
    const [added, atOnce] = await Promise.all([rated(5, 8), rated(8, null)]);
    expect(added.palate.mapCoordinates).toEqual(atOnce.palate.mapCoordinates);
    expect(added.palate.dynamicState.latentVector).toEqual(atOnce.palate.dynamicState.latentVector);
    expect(added.palate.dynamicState.eventCount).toBe(atOnce.palate.dynamicState.eventCount);
    // One pour was too smoky; then they answered that they like smoke. The later word stands.
    expect(atOnce.palate.aversions.smoke).toBe(true);
    expect(added.palate.aversions.smoke).toBe(false);
    const latest = (await getLatestElicitation(added.session))!;
    expect(latest.answers).toHaveLength(8);
    expect(latest.since).toBe(at(0));
    const pours = [...(await getKeptPours(added.session)).keys()];
    expect(replayTrack(quizStart(latest), pours, added.palate.mapCoordinates, 'record')).toHaveLength(pours.length + 1);
  });
});

it('keeps counting drinks from when the first answers were given, however many visits', () => {
  const first = quizOf(5, at(0)).record;
  const pour = { createdAt: at(1) } as PourRecord;
  expect(sinceFor(first, [pour])).toBe(at(0));
  expect(sinceFor({ ...first, createdAt: at(5), since: at(0) }, [pour])).toBe(at(0));
  // Rated before answering anything: from the first of them.
  expect(Date.parse(sinceFor(null, [pour, { createdAt: at(3) } as PourRecord])!)).toBeLessThan(Date.parse(at(1)));
  expect(sinceFor(null, [])).toBeUndefined();
});

it('lets the latest answer say what you avoid, and leaves the rest as it was', () => {
  const before = quizOf(5, at(0)).record;
  const all = quizOf(bank.length, at(1)).record;
  const now = { x: 0, y: 0, aversions: { smoke: true, bitter: true, anise: true }, vibeTags: { mine: 4 } };
  const same = withAnswers(now, before, before, [], 'device');
  expect(same).toMatchObject({ aversions: now.aversions, vibeTags: now.vibeTags });
  const after = withAnswers({ ...now, aversions: { smoke: false, bitter: false, anise: false } }, all, null, [], 'device');
  expect(after.aversions).toEqual(quizAversions(all));
  expect(after.vibeTags.mine).toBe(4);
});

describe('the questions of a second visit', () => {
  const answer = (given: readonly GivenAnswer[], earlier: number) => {
    const step = nextStep(given, earlier)!;
    return step.question ? [...given, { questionId: step.question.id, option: 0 }] : null;
  };
  const first = questions.slice(0, 6).map((q) => ({ questionId: q.id, option: 0 }));

  it('are a few not asked before, and can stop after any one', () => {
    let given: GivenAnswer[] = first;
    expect(nextStep(given, 6)).toMatchObject({ number: 1, atMost: MORE_QUESTIONS, progress: 0, result: null });
    for (let i = 1; i <= MORE_QUESTIONS; i++) {
      given = answer(given, 6)!;
      expect(nextStep(given, 6)!.result!.answers!.answers).toHaveLength(6 + i);
    }
    expect(nextStep(given, 6)!.question).toBeNull();
    expect(new Set(given.map((a) => a.questionId)).size).toBe(6 + MORE_QUESTIONS);
  });

  it('after a first guess, go on to finish the first visit instead', () => {
    let given: GivenAnswer[] = [{ questionId: nextStep([], 0, true)!.question!.id, option: 1 }];
    const second = nextStep(given, 0, true)!;
    expect(second).toMatchObject({ number: 2, atMost: GUESS_QUESTIONS, adding: false, result: null });
    given = [...given, { questionId: second.question!.id, option: 0 }];
    const { question, result } = nextStep(given, 0, true)!;
    expect(question).toBeNull();
    expect(result).toMatchObject({ first: true });
    expect(isFirstGuess(result!.answers)).toBe(true);

    expect(nextStep(given, GUESS_QUESTIONS)).toMatchObject({ number: 3, atMost: MAX_QUESTIONS, adding: false, result: null });
    while (nextStep(given, GUESS_QUESTIONS)!.question) given = answer(given, GUESS_QUESTIONS)!;
    expect(given.length).toBeGreaterThanOrEqual(MIN_QUESTIONS);
    const done = nextStep(given, GUESS_QUESTIONS)!.result!;
    expect(done.first).toBe(true);
    expect(isFirstGuess(done.answers)).toBe(false);
    // The same place as answering them all in one go.
    expect(done).toEqual({ ...nextStep(given)!.result!, answers: { ...nextStep(given)!.result!.answers, createdAt: done.answers!.createdAt } });
  });

  it('run out', () => {
    const all = questions.map((q) => ({ questionId: q.id, option: 0 }));
    expect(nextStep(all, all.length)!.question).toBeNull();
    expect(nextStep(all.slice(0, -1), all.length - 1)).toMatchObject({ number: 1, atMost: 1 });
    expect(nextStep([], 1)).toBeNull();
  });
});
