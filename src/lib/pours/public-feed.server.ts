import { isValidDid, isValidTid } from '@atproto/syntax';
import { drinkOf } from '@/lib/drinks/search';
import { resolvePublicRepo, type PublicActor } from '@/lib/atproto/public-read';
import { POUR_COLLECTION, readPour } from '@/lib/atproto/records';
import { workersEnv } from '@/lib/runtime';
import { publicReportHref } from '@/lib/pages/public-report.server';

const PILOT_AUTHORS = 6;
const PER_REPO = 24;
const MAX_ROWS = 6;
const MAX_AGE = 30 * 86_400_000;
const MAX_FUTURE_SKEW = 60_000;
const SNAPSHOT_TTL = 30_000;
const READ_BUDGET = 1_800;

type RecordEntry = { uri: string; value: unknown };
type AuthorRecords = { actor: PublicActor; records: RecordEntry[] };

type Pilot = {
  drink: string;
  authors: string[];
  venue: string | null;
  hide: string[];
  hideAtVenue: string[];
};

function isPourUri(uri: string, did: string): boolean {
  const prefix = `at://${did}/${POUR_COLLECTION}/`;
  return uri.startsWith(prefix) && isValidTid(uri.slice(prefix.length));
}

/** An unconfigured or malformed pilot is off. DIDs come from the operator, never a page visitor. */
export function parsePublicFeedPilot(raw: unknown): Pilot | null {
  if (typeof raw !== 'string' || raw.length > 12_000) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value?.drink !== 'string' || drinkOf({ slug: value.drink, name: '' })?.slug !== value.drink) return null;
    const { drink, authors, venue = null, hide = [], hideAtVenue = [] } = value;
    if (!Array.isArray(authors) || authors.length < 1 || authors.length > PILOT_AUTHORS || !authors.every((did) => isValidDid(did))) return null;
    if (venue !== null && !isValidDid(venue)) return null;
    if (![hide, hideAtVenue].every((list) => Array.isArray(list) && list.length <= 24 && list.every((uri) =>
      typeof uri === 'string' && authors.some((did) => isPourUri(uri, did))))) return null;
    return { drink, authors: [...new Set<string>(authors)], venue, hide, hideAtVenue };
  } catch {
    return null;
  }
}

let pilotPromise: Promise<Pilot | null> | undefined;
function currentPilot(): Promise<Pilot | null> {
  return pilotPromise ??= workersEnv().then((env) => {
    const pilot = parsePublicFeedPilot(env?.COTIDAL_PUBLIC_POUR_PILOT ?? process.env.COTIDAL_PUBLIC_POUR_PILOT);
    const reports = env?.COTIDAL_PUBLIC_REPORT_EMAIL ?? process.env.COTIDAL_PUBLIC_REPORT_EMAIL;
    // Match the report link's validation; a pilot without a way to report is off.
    return pilot && publicReportHref(reports, 'https://cotidal.invalid', `/drinks/${pilot.drink}`) ? pilot : null;
  });
}

/** The only display data admitted from a pour; no notes, places, photos or exact time. */
export type PublicPourRow = { did: string; handle: string; rating: number; day: string };
type Eligible = PublicPourRow & { uri: string; time: number; forVenue: boolean };

export function projectPublicPours(pilot: Pilot, sources: readonly AuthorRecords[], now: number): Eligible[] {
  return sources.flatMap(({ actor, records }) => {
    const { did, handle } = actor;
    if (!handle || actor.sample || !pilot.authors.includes(did)) return [];
    return records.slice(0, PER_REPO).flatMap(({ uri, value }) => {
      if (!isPourUri(uri, did) || pilot.hide.includes(uri)) return [];
      const pour = readPour(value);
      if (pour?.publicFeed !== true || pour.drink.slug !== pilot.drink) return [];
      const time = Date.parse(pour.createdAt);
      if (!Number.isFinite(time) || time < now - MAX_AGE || time > now + MAX_FUTURE_SKEW) return [];
      const forVenue = !!pilot.venue && !pour.isHomePour && pour.venue?.entity.did === pilot.venue && !pilot.hideAtVenue.includes(uri);
      return [{ did, handle, rating: pour.rating.hedonic, day: new Date(time).toISOString().slice(0, 10), uri, time, forVenue }];
    });
  }).sort((a, b) => b.time - a.time || b.uri.localeCompare(a.uri));
}

export function publicPourRows(eligible: readonly Eligible[], venue: boolean): PublicPourRow[] {
  const seen = new Set<string>();
  const rows: PublicPourRow[] = [];
  for (const { did, handle, day, rating, forVenue } of eligible) {
    if ((venue && !forVenue) || seen.has(did)) continue;
    seen.add(did);
    rows.push({ did, handle, day, rating });
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}

async function readPilot(pilot: Pilot): Promise<Eligible[]> {
  const timeout = AbortSignal.timeout(READ_BUDGET);
  // Budget the whole fan-out, not each fetch separately. No session, no Spaces,
  // no retries or pagination. Unresponsive sources are omitted, never served stale.
  const boundedFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: timeout });
  const results = await Promise.all(pilot.authors.map(async (did): Promise<AuthorRecords | null> => {
    try {
      timeout.throwIfAborted();
      const repo = await resolvePublicRepo(did, { fetch: boundedFetch });
      if (repo.status !== 'ok' || !repo.actor.handle || repo.actor.sample || !(await repo.isActive())) return null;
      const records = await repo.listRecordEntries(POUR_COLLECTION, PER_REPO);
      return { actor: repo.actor, records };
    } catch {
      return null;
    }
  }));
  return projectPublicPours(pilot, results.filter((result) => result !== null), Date.now());
}

let snapshot: { expires: number; rows: Promise<Eligible[]> } | undefined;
function snapshotFor(pilot: Pilot): Promise<Eligible[]> {
  if (!snapshot || snapshot.expires <= Date.now()) snapshot = { expires: Date.now() + SNAPSHOT_TTL, rows: readPilot(pilot) };
  return snapshot.rows;
}

/** Advance the current instance when an eligible rating just made it into the public repo. */
export function invalidatePublicPours(): void {
  snapshot = undefined;
}

export async function publicFeedDrinkFor(did: string): Promise<string | undefined> {
  const pilot = await currentPilot();
  return pilot?.authors.includes(did) ? pilot.drink : undefined;
}

export async function drinkPublicPours(slug: string): Promise<{ pilot: boolean; rows: PublicPourRow[] }> {
  const pilot = await currentPilot();
  if (!pilot || pilot.drink !== slug) return { pilot: false, rows: [] };
  return { pilot: true, rows: publicPourRows(await snapshotFor(pilot), false) };
}

/** Caller supplies the DID only after the venue route verified its domain. */
export async function venuePublicPours(did: string): Promise<{ drink: string; rows: PublicPourRow[] } | null> {
  const pilot = await currentPilot();
  if (!pilot || pilot.venue !== did) return null;
  return { drink: pilot.drink, rows: publicPourRows(await snapshotFor(pilot), true) };
}
