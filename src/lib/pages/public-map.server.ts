import type { Drink } from '../drinks/data';
import { chart, compare as compareCopy, publicMap, publicSafety, shareMap, site, taste as taste_ } from '../copy';
import { readPublicPalate, type PublicPalateResult } from '../atproto/public-read';
import { getLatestElicitation } from '../atproto/elicitation-repo';
import { getKeptPours } from '../atproto/pour-repo';
import { getRecollections } from '../atproto/recollection-repo';
import { publicMapLinks, publicMapPath } from '../atproto/paths';
import { oauthSession } from '../atproto/session';
import { readFollowedHandles, readFollowedPalates, type FollowedHandle, type FollowedOverlap } from '../atproto/follows-overlap';
import type { MapPoint } from '../palate/overlap';
import { compareWith } from '../palate/compare';
import { leanings, sampleTerrain } from '../palate/terrain';
import { currentRecollections, hedonicsOf, settledRatings } from '../palate/ratings';
import { evidenceFor, menuOf, ratingsOf, terrainOf } from '../palate/taste-reading';
import { CENTRE_START, quizStart, replayTrack } from '../palate/track';
import { buildPourStats } from '../views/pours-view';
import { loadRegister } from '../drinks/register.server';
import { titleOf } from '../drinks/register';
import { readMapView } from '../map/map-url';
import { comparedDrinks } from '../map/drawn';
import { rankForTable } from '../palate/overlays';
import { removalNotice } from './remove-rating.server';

/** How long the page waits for your follow list before drawing the compare field without suggestions. */
const FOLLOWED_HANDLES_MS = 1500;

/**
 * Server-side loader for `/p/[actor]` (and `/?palate=...` rewrites).
 * Resolves the subject palate, optional comparison palate (`with=` or signed-in
 * visitor), follows overlap on self-view, HTTP status/cache headers, and all
 * derived view-model fields.
 */
export async function loadPublicMapPage(actorParam: string, url: URL, request: Request) {
  const result = await readPublicPalate(actorParam, { taste: true });
  const { drink: viewDrink, type: viewType, with: withParam } = readMapView(url.searchParams);

  const session = result.status === 'ok' ? await oauthSession(request) : null;
  const isSelf = !!session && result.status === 'ok' && session.did === result.actor.did;

  const subject: MapPoint | null =
    result.status === 'ok'
      ? { x: result.palate.x, y: result.palate.y, aversions: result.palate.aversions }
      : null;

  const groundOf = (r: PublicPalateResult) =>
    r.status === 'ok' ? terrainOf(r.taste?.start ?? null, r.palate, r.taste?.ratings ?? []) : null;

  const otherActor = withParam ?? (session && !isSelf ? session.did : null);
  const otherResult =
    subject && otherActor && result.status === 'ok' && otherActor !== result.actor.did && otherActor !== result.actor.handle
      ? await readPublicPalate(otherActor, { taste: true })
      : null;
  const other = otherResult?.status === 'ok' ? otherResult : null;
  const otherIsYou = !!session && !!other && other.actor.did === session.did;
  const otherTerrain = other ? groundOf(other) : null;
  const otherGround = otherTerrain ? sampleTerrain(otherTerrain) : null;

  /** Everyone on this page who is not its reader: who its button ranks drinks for, with them. None on your own link. */
  const together =
    isSelf || result.status !== 'ok'
      ? []
      : [result.actor, ...(other && !otherIsYou ? [other.actor] : [])].map((actor) => actor.handle ?? actor.did);
  const isSample = (result.status === 'ok' || result.status === 'no-palate') && result.actor.sample === true;
  const subjectWho = isSelf ? publicMap.drinkFromYou : publicMap.title(result.status === 'ok' ? (result.actor.handle ?? publicSafety.unidentified) : '');
  const otherWho = other ? (otherIsYou ? publicMap.drinkFromYou : publicMap.title(other.actor.handle ?? publicSafety.unidentified)) : '';
  const subjectWhose = isSelf ? compareCopy.yours : compareCopy.theirs(subjectWho);

  const terrain = groundOf(result);
  // The people you follow are suggested in the compare field as you type (no script: a `<datalist>`), read alongside the rest.
  const [follows, keptPours, selfRecollections, selfQuiz, followedHandles] =
    isSelf && session && subject && terrain
      ? await Promise.all([
          url.searchParams.get('findFollows') === '1'
            ? readFollowedPalates(session.did, { terrain, aversions: subject.aversions }, { budgetMs: 2500 })
            : Promise.resolve([] as FollowedOverlap[]),
          getKeptPours(session, 50, false).catch(() => new Map()),
          getRecollections(session).then((r) => [...currentRecollections(r).values()]),
          getLatestElicitation(session).catch(() => null),
          readFollowedHandles(session.did, { timeoutMs: FOLLOWED_HANDLES_MS }),
        ])
      : ([[], new Map(), [], null, []] as [
          FollowedOverlap[],
          Awaited<ReturnType<typeof getKeptPours>>,
          Awaited<ReturnType<typeof getRecollections>>,
          Awaited<ReturnType<typeof getLatestElicitation>>,
          FollowedHandle[],
        ]);
  const selfPours = [...keptPours.keys()];
  const register = subject ? await loadRegister() : {};

  const taste = result.status === 'ok' ? (result.taste ?? null) : null;
  const ground = terrain ? sampleTerrain(terrain) : null;
  const lean = terrain ? leanings(terrain, 2) : [];
  const settled = settledRatings(taste?.ratings ?? []);
  const rated = hedonicsOf(settled);

  const reasonFor = (d: Drink) =>
    terrain
      ? (isSelf ? chart.reason : publicMap.reason)(
          evidenceFor(terrain, d).map((e) => ({ ...e, name: titleOf(register, e.name) })),
          settled.get(d.name)
        )
      : '';

  const subjectSide = terrain && subject ? { terrain, aversions: subject.aversions, point: { x: subject.x, y: subject.y } } : null;
  const otherSide =
    otherTerrain && other ? { terrain: otherTerrain, aversions: other.palate.aversions, point: { x: other.palate.x, y: other.palate.y } } : null;
  // With your own map to compare, theirs is read on yours, as a drink or a region is; otherwise the second is read on the first.
  const comparison =
    subjectSide && otherSide
      ? otherIsYou
        ? compareWith(otherSide, { kind: 'person', side: subjectSide })
        : compareWith(subjectSide, { kind: 'person', side: otherSide })
      : null;
  const comparedAs = otherIsYou
    ? { whose: compareCopy.yours, who: otherWho, other: subjectWho }
    : { whose: subjectWhose, who: subjectWho, other: otherWho };
  const menu = terrain && subject && !comparison ? menuOf(terrain, subject.aversions, rated) : [];
  // Compared, the map draws the comparison's drinks in place of the staples, as `/` does with `with=`.
  const compared =
    comparison && subject && terrain && other && otherTerrain
      ? comparedDrinks(
          comparison,
          rankForTable(
            [
              { id: 'subject', label: subjectWho, terrain, aversions: subject.aversions, rated },
              { id: 'other', label: otherWho, terrain: otherTerrain, aversions: other.palate.aversions, rated: ratingsOf(other.taste?.ratings ?? []) },
            ],
            undefined,
            8
          )
        )
      : null;

  const entryHref = (drink: Drink) => {
    const entry = register[drink.name];
    return entry ? `/drinks/${entry.slug}` : null;
  };
  const titleFor = (drink: Drink) => titleOf(register, drink.name);

  const name =
    result.status === 'ok' || result.status === 'no-palate'
      ? (result.actor.handle ?? publicSafety.unidentified)
      : result.status === 'unavailable' && result.actor
        ? (result.actor.handle ?? publicSafety.unidentified)
        : null;

  /** Sharing your own map: its links, and how the last share went. */
  const selfShare = (() => {
    if (!isSelf || result.status !== 'ok') return null;
    const { readable, permanent } = publicMapLinks(result.actor.did, result.actor);
    const has = (key: string) => url.searchParams.has(key);
    return {
      readable: new URL(readable, url).href,
      permanent: new URL(permanent, url).href,
      notice: has('shared')
        ? { text: shareMap.shared, error: false }
        : has('sharingready')
          ? { text: shareMap.ready, error: false }
          : has('sharefailed')
            ? { text: shareMap.failed, error: true }
            : null,
    };
  })();

  /** How taking a pour off your log went (`handleRemovePost`). */
  const selfRemoved = isSelf ? removalNotice(url.searchParams) : null;

  const httpStatus =
    result.status === 'invalid' || result.status === 'not-found' || result.status === 'no-palate'
      ? 404
      : result.status === 'unavailable'
        ? 503
        : 200;

  const cacheControl = session ? 'private, no-store' : 'public, max-age=0, s-maxage=30, must-revalidate';
  const pageTitle = name ? `${publicMap.title(name)} · ${site.name}` : site.name;
  const description = name && lean.length > 0 ? publicMap.description(name, taste_.phrases(lean)) : site.description;
  const canonical = result.status === 'ok' ? publicMapPath(result.actor.did) : undefined;
  const subjectHandle = result.status === 'ok' ? result.actor.handle : null;

  const selfStart = selfQuiz && subject ? quizStart(selfQuiz, subject.aversions) : null;
  const selfTrack =
    isSelf && subject
      ? replayTrack(selfStart ?? CENTRE_START, selfPours, { x: subject.x, y: subject.y }, 'record')
      : null;
  const selfStats = isSelf ? buildPourStats(selfPours, selfTrack, 'en') : [];

  return {
    result,
    viewDrink,
    viewType,
    withParam,
    session,
    isSelf,
    subject,
    other,
    otherIsYou,
    otherGround,
    together,
    isSample,
    subjectWho,
    otherWho,
    subjectWhose,
    follows,
    followedHandles,
    lookedForFollows: isSelf && url.searchParams.get('findFollows') === '1',
    register,
    selfPours,
    keptPours,
    selfRemoved,
    selfRecollections,
    selfTrack,
    selfStats,
    ground,
    lean,
    settled,
    reasonFor,
    subjectSide,
    comparison,
    comparedAs,
    menu,
    compared,
    entryHref,
    titleFor,
    titleOfName: (n: string) => titleOf(register, n),
    name,
    selfShare,
    httpStatus,
    cacheControl,
    pageTitle,
    description,
    canonical,
    subjectHandle,
  };
}
