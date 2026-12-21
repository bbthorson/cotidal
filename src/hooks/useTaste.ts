import { useCallback, useMemo } from 'react';
import type { Drink } from '@/lib/drinks/data';
import { chart, mapPage } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import { userFromProfile } from '@/lib/palate/profile';
import { lastPourByDrink } from '@/lib/pours/pour-history';
import type { Side } from '@/lib/palate/compare';
import { buildTerrain, evidenceAt, kindOf, leanings, sampleTerrain, type TerrainStart } from '@/lib/palate/terrain';
import { buildPourStats } from '@/lib/views/pours-view';
import { useMemberData } from '@/hooks/useMemberData';
import { useMenu } from '@/hooks/useMenu';
import { useTrack } from '@/hooks/useTrack';

/**
 * Your taste, as the map screen reads it: the account or device's palate and
 * pours (`useMemberData`), the terrain they make (`buildTerrain`, from where
 * the questions put you and every pour since), your menu, and what your pours
 * add up to. Everything here is derived; nothing a tap changes lives here.
 */
export function useTaste(register: Register, member: { did: string; handle: string | null } | null) {
  const isMember = !!member;
  const { profile, setProfile, forgetProfile, pours, start, reload, quizSave, accountIssue, retryAccountRead } = useMemberData(member?.did ?? null);
  const history = useMemo(() => pours ?? [], [pours]);
  const user = useMemo(() => userFromProfile(profile), [profile]);
  const { scored, menu } = useMenu(user, profile?.vibeTags, history, start);
  const { track, fromQuiz } = useTrack(isMember, profile, pours, start);
  const name = useCallback((n: string) => titleOf(register, n), [register]);

  // Your terrain, as the map draws it: where the questions put you (or your point, with no quiz) and every pour since.
  const terrainStart: TerrainStart | null = useMemo(
    () => start ?? (profile ? { x: profile.x, y: profile.y, ...(profile.variance ? { variance: profile.variance } : {}) } : null),
    [start, profile]
  );
  const terrain = useMemo(() => (terrainStart ? buildTerrain(terrainStart, history) : null), [terrainStart, history]);
  const ground = useMemo(() => (terrain ? sampleTerrain(terrain, 0.5) : null), [terrain]);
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

  /** What put a drink where it stands: your ratings near it, or your answers (`chart.reason`). */
  const reasonFor = useCallback(
    (d: Drink) => {
      const rated = lastPour.get(d.name)?.rating.hedonic;
      const near = terrain
        ? evidenceAt(terrain, d.x, d.y, kindOf(d))
            .filter((e) => e.drink.name !== d.name)
            .map((e) => ({ name: name(e.drink.name), hedonic: e.hedonic }))
        : [];
      return chart.reason(near, rated);
    },
    [terrain, lastPour, name]
  );

  return {
    isMember,
    profile,
    setProfile,
    quizSave,
    accountIssue,
    retryAccountRead,
    forgetProfile,
    pours,
    history,
    start,
    terrainStart,
    reload,
    register,
    name,
    /** No coordinate yet: the map shows the drinks and the card asks the questions. */
    cold: !profile,

    // The map
    ground,
    side,
    lastPour,
    leanings: lean,

    // Your menu, each drink with what put it there
    scored,
    menu: menu.map((d) => ({ ...d, reason: reasonFor(d) })),
    reasonFor,

    // What your pours add up to
    track,
    startLabel: fromQuiz ? mapPage.started : mapPage.startedCentre,
    stats: buildPourStats(history, track),
  };
}
