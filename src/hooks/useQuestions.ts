import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { publishElicitation } from '@/lib/api-client';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import { START_OVER_PARAM } from '@/lib/atproto/paths';
import { loadLastQuiz, loadOpenBar, saveProfile } from '@/lib/device-store';
import { isSampleBar } from '@/lib/drinks/open-bar';
import type { AxisBelief } from '@/lib/palate/belief-state';
import type { Side } from '@/lib/palate/compare';
import { answersEffect, type AnswersEffect } from '@/lib/palate/answers-effect';
import { guestWithAnswers, movedFrom } from '@/lib/palate/guest-palate';
import { toDynamicRecord } from '@/lib/palate/palate-state';
import { tolerancesFromDynamic, type UserProfile } from '@/lib/palate/profile';
import type { GivenAnswer } from '@/lib/palate/question-step';
import { settledRatings, tasteRatings } from '@/lib/palate/ratings';
import { buildTerrain, sampleTerrain, type TerrainStart } from '@/lib/palate/terrain';
import { quizStart } from '@/lib/palate/track';
import { sinceFor, withAnswers } from '@/lib/palate/with-answers';
import { afterQuestions, mapHref, mapMenuHref, passesQuestions, resumeMenuHref } from '@/lib/site-nav';
import { takeParam } from '@/lib/utils';
import { useMemberData } from './useMemberData';

/** Where the answers landed: a first coordinate, or what more answers did to a taste already there. */
export type Landed =
  | { kind: 'first'; point: { x: number; y: number }; unsaved: boolean }
  | { kind: 'more'; effect: AnswersEffect; side: Side };

const sideOf = (start: TerrainStart, profile: UserProfile, ratings: Parameters<typeof buildTerrain>[1]): Side => ({
  terrain: buildTerrain(start, ratings),
  point: { x: profile.x, y: profile.y },
  aversions: movedFrom(profile).aversions,
});

/**
 * The questions' page (`/questions`): who is answering, what their answers do,
 * and where they go next.
 *
 * With no coordinate it is the first visit, which places one. With one, the
 * answers add to it (`withAnswers`): only questions not asked before, and
 * everything rated still counts. `?startover=1` (Reset your taste) is a first
 * visit whatever is there. Which it is holds from the first answer, so saving
 * doesn't turn one into the other.
 */
export function useQuestions({ did, startOver, expected }: { did: string | null; startOver: boolean; /** The server's word that there is a coordinate to read (`readerHasTaste`). */ expected: boolean }) {
  const data = useMemberData(did);
  const { profile, read, pours, recollections, quiz, quizSave, accountIssue, forgetProfile, place } = data;
  const [held, setHeld] = useState<'first' | 'more' | null>(null);
  const [axes, setAxes] = useState<Record<'x' | 'y', AxisBelief> | null>(null);
  const [landed, setLanded] = useState<Landed | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [came, setCame] = useState<{ to: string | null; bar: boolean; passing: boolean }>({ to: null, bar: false, passing: false });

  useLayoutEffect(() => {
    if (startOver) forgetProfile();
    const params = new URLSearchParams(window.location.search);
    const to = afterQuestions(params);
    const kept = loadOpenBar();
    // A menu left open on the map is where they were: it opens again with the map. A made-up bar's was only for a look.
    const open = !!kept && !kept.away && !isSampleBar(kept);
    setCame({ to: to ?? (open ? resumeMenuHref : null), bar: !!to?.includes('venue=') || (!to && open), passing: passesQuestions(params) });
    // Arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const adding = held ? held === 'more' : !startOver && !!profile;
  // Someone sent here on the way to a drink or a menu, who turns out to have a coordinate, goes straight on.
  const onward = !held && adding && came.passing ? came.to : null;
  useEffect(() => {
    if (onward) window.location.replace(onward);
  }, [onward]);

  /**
   * `trouble`: an account that can't be read. Answers on top of ones we can't
   * see would leave those behind, so nothing is asked until it can.
   */
  const state: 'reading' | 'trouble' | 'first' | 'more' =
    held ?? (startOver ? 'first' : did && accountIssue ? 'trouble' : profile ? (pours && !onward ? 'more' : 'reading') : read || !expected ? 'first' : 'reading');

  const earlier: readonly GivenAnswer[] = useMemo(
    () => (state === 'more' && quiz ? quiz.answers.map((a) => ({ questionId: a.questionId, option: a.chosen })) : []),
    [state, quiz]
  );
  const ratings = useMemo(() => (adding ? tasteRatings(pours ?? [], recollections) : []), [adding, pours, recollections]);
  const settled = useMemo(() => settledRatings(ratings), [ratings]);

  const onAnswered = useCallback(() => setHeld((was) => was ?? (state === 'more' ? 'more' : 'first')), [state]);

  const onLanded = useCallback((placed: UserProfile, answers: ElicitationRecord | null, first: boolean) => {
    // Started over, and done: reading this address again must not clear what was just answered.
    takeParam(START_OVER_PARAM);
    if (!adding || !profile || !answers) {
      place(placed, answers);
      setLanded({ kind: 'first', point: { x: placed.x, y: placed.y }, unsaved: !answers });
      return;
    }

    const since = sinceFor(quiz, pours ?? []);
    const all: ElicitationRecord = { ...answers, ...(since ? { since } : {}) };
    let next: UserProfile;
    if (did) {
      const { at, state: model, aversions, vibeTags } = withAnswers(movedFrom(profile), all, quiz, pours ?? [], 'record');
      const tolerances = tolerancesFromDynamic(toDynamicRecord(model));
      next = { ...at, dislikesSmoke: aversions.smoke, dislikesBitter: aversions.bitter, dislikesAnise: aversions.anise, vibeTags, ...(tolerances ? { tolerances } : {}) };
      quizSave.submit(next, all, true);
    } else {
      next = guestWithAnswers(profile, all, loadLastQuiz());
      saveProfile(next);
      void publishElicitation(all);
    }
    // Going on from a first guess ends as any first visit does: where they put you.
    if (quiz && first) {
      setLanded({ kind: 'first', point: { x: next.x, y: next.y }, unsaved: false });
      return;
    }
    const before = sideOf(quiz ? quizStart(quiz) : profile, profile, ratings);
    const side = sideOf(quizStart(all), next, ratings);
    setLanded({ kind: 'more', effect: answersEffect(before, side), side });
  }, [adding, did, place, pours, profile, quiz, quizSave, ratings]);

  const ground = useMemo(() => {
    if (landed?.kind === 'more') return sampleTerrain(landed.side.terrain);
    if (!axes) return null;
    return sampleTerrain(buildTerrain({ x: axes.x.mean, y: axes.y.mean, variance: { x: axes.x.variance, y: axes.y.variance } }, ratings));
  }, [axes, landed, ratings]);

  // On from here once the account has the answers, or this device is keeping them for it.
  const { saving, pending, kept } = quizSave;
  useEffect(() => {
    if (!leaving || saving) return;
    if (pending && !kept) {
      setLeaving(null);
      return;
    }
    window.location.assign(leaving);
  }, [leaving, saving, pending, kept]);

  return {
    state,
    earlier,
    onAnswered,
    onLanded,
    setAxes,
    landed,
    ground,
    /** The rating that speaks for each drink, for the map: none on a first visit. */
    settled,
    /** Where they were on the way to, if anywhere, and whether it is a bar's menu. */
    came,
    leaving: leaving !== null,
    leave: setLeaving,
    /** Out without finishing: a stranger to the map as it is, never back to the front door. */
    skipTo: came.to ?? (profile ? mapHref : mapMenuHref),
    quizSave,
    accountIssue,
    retryAccountRead: data.retryAccountRead,
  };
}
