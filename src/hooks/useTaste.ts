import { useCallback, useMemo } from 'react';
import type { PlacedDrink } from '@/lib/drinks/data';
import { chart, mapPage } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import { userFromProfile, type UserProfile } from '@/lib/palate/profile';
import { isFirstGuess } from '@/lib/palate/with-answers';
import { openAversions } from '@/lib/palate/without-pours';
import { lastPourByDrink } from '@/lib/pours/pour-history';
import { clearPercentOf } from '@/lib/palate/fog';
import { recollectionRecord, withRecollections, type Remembered } from '@/lib/pours/recollections';
import { currentRecollections, settledRatings, tasteRatings } from '@/lib/palate/ratings';
import { LIKED_AT } from '@/lib/palate/scoring';
import type { Side } from '@/lib/palate/compare';
import { buildTerrain, evidenceAt, kindOf, leanings, sampleTerrain, type TerrainStart } from '@/lib/palate/terrain';
import { buildPourStats } from '@/lib/views/pours-view';
import { useMemberData } from '@/hooks/useMemberData';
import { useMenu } from '@/hooks/useMenu';
import { useTrack } from '@/hooks/useTrack';

/**
 * Your taste, as the map screen reads it: the account or device's palate and
 * ratings (`useMemberData`), the terrain they make (`buildTerrain`, from where
 * the questions put you and everything rated since), your menu, and what your pours
 * add up to. Everything here is derived; nothing a tap changes lives here.
 */
export function useTaste(
  register: Register,
  member: { did: string; handle: string | null } | null,
  /** Drinks scored from memory and not kept yet (`useKnownDrinks`): the ground is drawn with them. */
  drafts: readonly Remembered[],
  /** The server's word that there is a coordinate to read (`readerHasTaste`). */
  expected: boolean,
  /** What stands in for a coordinate until there is one, and is not kept: the centre while rating drinks from memory, or where the first answers point. */
  meanwhile: UserProfile | null
) {
  const isMember = !!member;
  const { profile: kept, read, setProfile, place, forgetProfile, pours, recollections, remember, removePour, forgetDrink, resetGuest, quiz, start, reload, quizSave, accountIssue, retryAccountRead } = useMemberData(member?.did ?? null);
  /** Whether there is a coordinate is known: none is stood in for one still being read. */
  const settledRead = read || !expected;
  const profile = kept ?? (settledRead ? meanwhile : null);
  const history = useMemo(() => pours ?? [], [pours]);
  // Everything you have rated, poured or remembered: what the terrain, the menus and the map read.
  // `history` is pours alone, for what is about occasions: the log, the track, your bars.
  const ratings = useMemo(() => {
    const now = new Date().toISOString();
    return tasteRatings(history, withRecollections(recollections, drafts.map((d) => recollectionRecord(d, now))));
  }, [history, recollections, drafts]);
  const user = useMemo(() => userFromProfile(profile), [profile]);
  const rough = useMemo(() => (kept && quiz && isFirstGuess(quiz) && ratings.length === 0 ? openAversions(quiz) : null), [kept, quiz, ratings]);
  const { scored, menu } = useMenu(user, profile?.vibeTags, ratings, start);
  const { track, fromQuiz } = useTrack(isMember, profile, pours, start);
  const name = useCallback((n: string) => titleOf(register, n), [register]);

  // Your terrain, as the map draws it: where the questions put you (or your point, with no quiz) and everything rated since.
  const terrainStart: TerrainStart | null = useMemo(
    () => start ?? (profile ? { x: profile.x, y: profile.y, ...(profile.variance ? { variance: profile.variance } : {}) } : null),
    [start, profile]
  );
  const terrain = useMemo(() => (terrainStart ? buildTerrain(terrainStart, ratings) : null), [terrainStart, ratings]);
  const ground = useMemo(() => (terrain ? sampleTerrain(terrain) : null), [terrain]);
  const clearPercent = useMemo(() => (terrain ? clearPercentOf(terrain) : 0), [terrain]);
  // Your taste as one side of a comparison (`compare.ts`): what a drink, or a person, is measured against.
  const side: Side | null = useMemo(
    () =>
      terrain && profile
        ? { terrain, point: { x: profile.x, y: profile.y }, aversions: { smoke: profile.dislikesSmoke, bitter: profile.dislikesBitter, anise: profile.dislikesAnise } }
        : null,
    [terrain, profile]
  );
  const lean = useMemo(() => (terrain ? leanings(terrain, 2) : []), [terrain]);
  const lastPour = useMemo(() => lastPourByDrink(history), [history]);
  const recalled = useMemo(() => currentRecollections(recollections), [recollections]);
  const settled = useMemo(() => settledRatings(ratings), [ratings]);

  /**
   * Whether any questions were answered. A guest who skipped them has a
   * coordinate too, at the centre until a rating moves it; off the centre with
   * nothing rated, only answers can have put it there.
   */
  const answered = !!start || !!profile?.variance || (!!profile && ratings.length === 0 && (profile.x !== 0 || profile.y !== 0));
  /**
   * What put a drink where it stands: your rating of it, your ratings near it,
   * or your answers (`chart.reason`); null when you have given none of them.
   */
  const reasonFor = useCallback(
    (d: PlacedDrink): string | null => {
      const near = terrain
        ? evidenceAt(terrain, d.x, d.y, kindOf(d))
            .filter((e) => e.drink.name !== d.name)
            .map((e) => ({ name: name(e.drink.name), hedonic: e.hedonic, source: e.source }))
        : [];
      const rated = settled.get(d.name);
      return near.length || rated || answered ? chart.reason(near, rated) : null;
    },
    [terrain, settled, answered, name]
  );

  /** The drink you liked that is nearest one, by title: what a listed drink is like. */
  const likeFor = useCallback(
    (d: { x: number; y: number; name: string }): string | null => {
      const liked = terrain && evidenceAt(terrain, d.x, d.y, undefined, Infinity).filter((e) => e.drink.name !== d.name && e.hedonic >= LIKED_AT);
      return liked?.length ? name(liked.reduce((a, b) => (b.distance < a.distance ? b : a)).drink.name) : null;
    },
    [terrain, name]
  );

  return {
    isMember,
    profile,
    setProfile,
    place,
    quizSave,
    accountIssue,
    retryAccountRead,
    forgetProfile,
    pours,
    history,
    ratings,
    remember,
    removePour,
    forgetDrink,
    resetGuest,
    start,
    terrainStart,
    reload,
    register,
    name,
    /** There should be a coordinate, and it is still being read: nothing is asked or ranked until it is. */
    waiting: expected && !profile && !read,
    /** No coordinate: the map shows the drinks and the card asks the questions. */
    cold: !profile && settledRead,
    /** No coordinate is kept, whatever stands in for one. */
    unplaced: !kept && settledRead,
    /** All there is to go on is a first guess's answers: what they left unsettled. */
    rough,

    // The map
    ground,
    clearPercent,
    side,
    lastPour,
    /** Your latest word on each drink rated from memory, by its name on the map. */
    recalled,
    /** The rating that speaks for each drink, poured or remembered. */
    settled,
    leanings: lean,

    // Your menu, each drink with what put it there
    scored,
    menu: menu.map((d) => ({ ...d, reason: reasonFor(d) })),
    reasonFor,
    likeFor,

    // What your pours add up to
    track,
    startLabel: fromQuiz ? mapPage.started : mapPage.startedCentre,
    stats: buildPourStats(history, track),
  };
}
