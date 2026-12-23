import { isValidDid, isValidHandle } from '@atproto/syntax';
import { z } from 'zod';
import { readPublicPalate, type PublicPalateResult, type ReadOptions } from './public-read';
import { publicMapPath } from './paths';
import { compareTerrains, type TerrainSide } from '../palate/overlap';
import { leanings } from '../palate/terrain';
import { terrainOf } from '../palate/taste-reading';
import { taste as tasteCopy } from '../copy';

/**
 * Social overlap via the user's existing Bluesky follow graph — never a second
 * social graph built inside Cotidal.
 *
 * Reads public `app.bsky.graph.getFollows`, checks each followed account for a
 * published `app.cotidal.palate`, and surfaces ONLY the intersection, leading
 * with contrast drinks. Each is read with their taste (`public-taste.ts`)
 * and compared as ground (`compareTerrains`), as their map compares them.
 */

const PUBLIC_BSKY_API = 'https://public.api.bsky.app';
const TIMEOUT_MS = 4000;
const MAX_FOLLOWS = 30;
/** The most a handle field suggests: one page of `getFollows`. */
const MAX_SUGGESTED = 100;
const CONCURRENCY = 6;

export interface FollowedOverlap {
  did: string;
  handle: string | null;
  displayName: string | null;
  /** Their taste in the axes' words (`leanings`): "crisp and sweet · rich and savory". */
  leans: string;
  /** How many of their top ten drinks are in yours (`compareTerrains`). */
  inCommon: number;
  theirs: string | null;
  yours: string | null;
  shared: string | null;
  path: string;
}

/** One account of a follow list, as we use it. A name that isn't text is left out; an account with no DID is not one. */
const FollowSchema = z.object({
  did: z.string().refine(isValidDid),
  handle: z.string().optional().catch(undefined),
  displayName: z.string().optional().catch(undefined),
});
type BskyFollow = z.infer<typeof FollowSchema>;

/** Each entry is checked alone, so one bad account does not lose the list. */
const FollowsSchema = z.object({ follows: z.array(z.unknown()) });

async function fetchFollows(did: string, fetchImpl: typeof fetch, limit = MAX_FOLLOWS, timeoutMs = TIMEOUT_MS): Promise<BskyFollow[]> {
  const url = new URL('/xrpc/app.bsky.graph.getFollows', PUBLIC_BSKY_API);
  url.searchParams.set('actor', did);
  url.searchParams.set('limit', String(limit));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url.toString(), { signal: controller.signal });
    if (!res.ok) return [];
    const body = FollowsSchema.safeParse(await res.json());
    if (!body.success) return [];
    return body.data.follows.slice(0, limit).flatMap((entry) => FollowSchema.safeParse(entry).data ?? []);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export interface FollowsOverlapOptions extends ReadOptions {
  readPalate?: (actor: string) => Promise<PublicPalateResult>;
  /**
   * Stop starting new lookups once this many milliseconds have passed, and
   * answer with the follows read so far. A page that renders the list on the
   * server sets it, so a slow follow graph cannot hold the page back.
   */
  budgetMs?: number;
  /** The clock, for tests. */
  now?: () => number;
}

/**
 * Return the intersection of `did`'s Bluesky follows who have published a
 * Cotidal palate, compared against `viewer`'s taste, most in common first.
 * Never throws.
 */
export async function readFollowedPalates(
  did: string,
  viewer: TerrainSide,
  options: FollowsOverlapOptions = {}
): Promise<FollowedOverlap[]> {
  const fetchImpl = options.fetch ?? fetch;
  const readPalate = options.readPalate ?? ((actor: string) => readPublicPalate(actor, { ...options, taste: true }));

  const now = options.now ?? Date.now;
  const deadline = options.budgetMs === undefined ? Infinity : now() + options.budgetMs;

  const follows = await fetchFollows(did, fetchImpl);
  if (follows.length === 0) return [];

  const out: FollowedOverlap[] = [];
  for (let i = 0; i < follows.length && now() < deadline; i += CONCURRENCY) {
    const batch = follows.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (f) => {
        if (f.did === did) return null;
        const res = await readPalate(f.did).catch(() => ({ status: 'unavailable' as const, actor: null }));
        if (res.status !== 'ok' || res.actor.did !== f.did) return null;
        const terrain = terrainOf(res.taste?.start ?? null, res.palate, res.taste?.ratings ?? []);
        const overlap = compareTerrains({ terrain, aversions: res.palate.aversions }, viewer);
        const handle = res.actor.handle;
        return {
          did: res.actor.did,
          handle,
          displayName: f.displayName?.trim() || null,
          leans: tasteCopy.phrases(leanings(terrain, 2)),
          inCommon: overlap.inCommon,
          theirs: overlap.firstOnly?.name ?? null,
          yours: overlap.secondOnly?.name ?? null,
          shared: overlap.shared?.name ?? null,
          path: publicMapPath(res.actor.did),
        } satisfies FollowedOverlap;
      })
    );
    for (const item of results) if (item) out.push(item);
  }

  return out.sort((a, b) => b.inCommon - a.inCommon || (a.handle ?? a.did).localeCompare(b.handle ?? b.did));
}

export interface FollowedHandle {
  handle: string;
  displayName: string | null;
}

/**
 * The handles `did` follows, for a field that names someone to compare with
 * to suggest as it is typed (a `<datalist>`, so the page needs no script).
 * Only the follow list is read, not anyone's palate: suggesting someone
 * claims nothing about them. A handle that does not check, or no longer
 * resolves (`handle.invalid`), is left out. Never throws; slow is empty.
 */
export async function readFollowedHandles(did: string, options: { fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<FollowedHandle[]> {
  const follows = await fetchFollows(did, options.fetch ?? fetch, MAX_SUGGESTED, options.timeoutMs);
  const seen = new Set<string>();
  const out: FollowedHandle[] = [];
  for (const f of follows) {
    const handle = f.handle?.trim().toLowerCase();
    if (!handle || handle === 'handle.invalid' || !isValidHandle(handle) || f.did === did || seen.has(handle)) continue;
    seen.add(handle);
    out.push({ handle, displayName: f.displayName?.trim() || null });
  }
  return out;
}
