import type { Ask } from './drinks/ask';
import type { UserProfile } from '@/lib/palate/profile';
import type { PourRecord, PerceivedIntensities, ElicitationRecord, RecollectionRecord } from '@/lib/atproto/records';
import type { BaseSpirit, Glassware } from '@/lib/atproto/vocab';
import { apiErrors } from '@/lib/copy';
import type { Remembered } from '@/lib/pours/recollections';
import { readPhotoOcrOutcome, type PhotoOcrOutcome } from '@/lib/drinks/menu-ocr-contract';
import type { GivenAnswer, QuestionStep } from '@/lib/palate/question-step';
import { measuredFrom, roundPoint, type OsmBar } from '@/lib/drinks/osm';
import { clearPendingAnswers, loadPendingAnswers, saveLastQuiz, savePendingAnswers } from '@/lib/device-store';

export interface LogDrinkOptions {
  drinkName: string;
  /** Who makes it, for a drink sold under its maker's name. */
  producer?: string;
  rating: number;
  glmsValence?: number;
  baseSpirit?: BaseSpirit;
  isHomePour?: boolean;
  location?: string;
  /** `did`: the bar's account, when it was opened from its own page (`/v/<handle>`). */
  venue?: { name: string; did?: string; lat?: number; lng?: number };
  perceivedIntensities?: PerceivedIntensities;
  cata?: string[];
  glassware?: Glassware;
  garnish?: string;
  deviations?: string[];
  note?: string;
  /** Only when the drinker was asked; never inferred from the rating. */
  wouldOrderAgain?: boolean;
  crosspostToFeed?: boolean;
  /** Separate per-pour opt-in to Cotidal featuring an already-public repo record. */
  publicFeed?: boolean;
  /**
   * Write it into `venue.did`'s bar space instead of the public repo, for
   * that bar alone. Never falls back to a public write.
   */
  shareWithBar?: boolean;
}

export interface MemberSnapshot {
  profile: UserProfile | null;
  pours: PourRecord[];
  quiz: ElicitationRecord | null;
  /** Drinks rated from memory, newest first. */
  recollections: RecollectionRecord[];
}

export type AccountReadIssue = 'signed-out' | 'unavailable';
type AccountRead<T> = ({ status: 'ok' | 'empty' } & T) | { status: AccountReadIssue };

async function readAccount<T extends { pours: PourRecord[] }>(url: string, complete: (data: T) => boolean): Promise<AccountRead<T>> {
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (res.status === 401 && data?.status === 'signed-out') return { status: 'signed-out' };
    if (res.ok && (data?.status === 'ok' || data?.status === 'empty') && Array.isArray(data.pours) && complete(data)) return data;
  } catch {
    // Network and malformed replies aren't empty accounts.
  }
  return { status: 'unavailable' };
}

/** How long to wait before each quiet second try. A session read just after it is written can miss, and then not. */
const READ_AGAIN_MS = [1000, 3000];

/** A signed-in member's palate, recent pours, latest quiz and recollections in one request, asked again before it is said to have failed. */
export async function getMemberSnapshot(limit = 50): Promise<AccountRead<MemberSnapshot>> {
  const read = () => readAccount<MemberSnapshot>(`/api/me?limit=${limit}`, (data) => 'profile' in data && 'quiz' in data && Array.isArray(data.recollections));
  let snapshot = await read();
  for (const wait of READ_AGAIN_MS) {
    if (snapshot.status !== 'unavailable') break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    snapshot = await read();
  }
  return snapshot;
}

export const getConnectedPours = (limit = 50) => readAccount<{ pours: PourRecord[] }>(`/api/me/pours?limit=${limit}`, () => true);

export async function publishPalate(profile: UserProfile, did?: string): Promise<{ success: boolean; uri?: string; error?: string }> {
  try {
    const res = await fetch('/api/me/palate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(did ? { 'X-Cotidal-Account': did } : {}) },
      body: JSON.stringify(profile),
    });
    if (!res.ok) return { success: false, error: apiErrors.publishFailed };
    return await res.json();
  } catch {
    return { success: false, error: apiErrors.publishFailed };
  }
}

/** A next question later than this has not come: a bar's signal can hold a request open for minutes. */
const QUESTION_WAIT_MS = 8000;

/** What to ask after these answers (`/api/questions`), the first `earlier` of them from earlier visits, or `null` when it could not be asked. */
export async function nextQuestion(answers: readonly GivenAnswer[], earlier: number, guess = false): Promise<QuestionStep | null> {
  try {
    const res = await fetch('/api/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, earlier, guess }),
      signal: AbortSignal.timeout(QUESTION_WAIT_MS),
    });
    const step = res.ok ? await res.json() : null;
    return step?.axes && (step.question || step.result) ? step : null;
  } catch {
    return null;
  }
}

/** Longer than the server's own two tries. */
const NEARBY_WAIT_MS = 15_000;

/**
 * Bars near a point (`/api/nearby`), nearest first, or `null` when there was no
 * answer. The point leaves rounded; the distances are from the true one.
 */
export async function nearbyBars(point: { lat: number; lon: number }): Promise<OsmBar[] | null> {
  try {
    const res = await fetch('/api/nearby', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(roundPoint(point)),
      signal: AbortSignal.timeout(NEARBY_WAIT_MS),
    });
    const data = res.ok ? await res.json() : null;
    return Array.isArray(data?.bars) ? measuredFrom(data.bars, point) : null;
  } catch {
    return null;
  }
}

/** `more`: they add to the account's own answers, so its palate moves with them (`/api/me/answers`). */
export async function postElicitation(record: ElicitationRecord, retry?: { did: string; id: string; more?: boolean }): Promise<boolean> {
  try {
    const res = await fetch(retry?.more ? '/api/me/answers' : '/api/me/elicitation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(retry ? { 'X-Cotidal-Account': retry.did, 'X-Cotidal-Quiz': retry.id } : {}) },
      body: JSON.stringify(record),
    });
    return res.ok && (await res.json())?.success === true;
  } catch {
    return false;
  }
}

/**
 * Log a finished quiz's answers. They are kept on this device until the
 * write succeeds, so a guest's answers follow them when they sign in
 * (`flushPendingElicitation`). Only the latest quiz waits; a retake as a
 * guest replaces it.
 */
export async function publishElicitation(record: ElicitationRecord): Promise<boolean> {
  savePendingAnswers(record);
  saveLastQuiz(record);
  return flushPendingElicitation(record);
}

/** Publish answers left waiting on this device, if any; clears them on success. */
export async function flushPendingElicitation(record?: ElicitationRecord): Promise<boolean> {
  const pending = record ?? loadPendingAnswers();
  if (!pending) return false;
  const ok = await postElicitation(pending);
  if (ok) clearPendingAnswers();
  return ok;
}

export async function logDrinkFeedback(
  options: LogDrinkOptions
): Promise<{ success: boolean; profile?: UserProfile; uri?: string; error?: string; publicFeedDrink?: string; crosspost?: 'posted' | 'failed' | 'permission-needed' }> {
  try {
    const res = await fetch('/api/me/pours', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    return await res.json();
  } catch {
    return { success: false, error: apiErrors.logFailed };
  }
}

/** Write drinks rated from memory to the member's account: all of them, or none and why. */
export async function saveRecollections(ratings: readonly Remembered[]): Promise<{ recollections: RecollectionRecord[] } | { error: string }> {
  try {
    const res = await fetch('/api/me/recollections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ratings }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data?.recollections)) return { recollections: data.recollections };
    return { error: typeof data?.error === 'string' ? data.error : apiErrors.rememberFailed };
  } catch {
    return { error: apiErrors.rememberFailed };
  }
}

export interface MenuPhotoToPost {
  image: string;
  width: number;
  height: number;
  text: string;
  /** `did`: the bar's account, when it was opened from its own page. */
  venue: { name: string; did?: string; lat?: number; lon?: number };
  drinks: string[];
  creditAuthor: boolean;
}

/** Post a menu photo to the member's Bluesky: the post's link, or why not. */
export async function postMenuPhoto(photo: MenuPhotoToPost): Promise<{ url: string } | { error: string; permissionNeeded?: boolean }> {
  try {
    const res = await fetch('/api/me/photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(photo),
    });
    const data = await res.json();
    if (res.ok && typeof data?.url === 'string') return { url: data.url };
    return { error: typeof data?.error === 'string' ? data.error : apiErrors.photoPostFailed, ...(res.status === 403 ? { permissionNeeded: true } : {}) };
  } catch {
    return { error: apiErrors.photoPostFailed };
  }
}

/** Fetch someone's public palate + tasting history for `/` overlays (`with=` / `table=`). */
export async function fetchPublicPalate(
  actor: string
): Promise<import('@/lib/atproto/public-read').PublicPalateResult> {
  try {
    const res = await fetch(`/api/palate?actor=${encodeURIComponent(actor)}`);
    return (await res.json()) as import('@/lib/atproto/public-read').PublicPalateResult;
  } catch {
    return { status: 'unavailable', actor: null };
  }
}

export interface CaptureMenuResponse {
  lines: string[];
  method: 'photo' | 'manual';
  requiresSignIn?: boolean;
  ocr?: PhotoOcrOutcome;
  outcome: string | null;
}

/** Capture a bar menu from a photo or pasted text via `/api/menu/capture`. */
export async function captureMenu(payload: {
  text?: string;
  image?: string;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}): Promise<CaptureMenuResponse | null> {
  try {
    const res = await fetch('/api/menu/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      lines: Array.isArray(data.lines) ? data.lines : [],
      method: data.method === 'photo' ? 'photo' : 'manual',
      requiresSignIn: !!data.requiresSignIn,
      ocr: readPhotoOcrOutcome(data.ocr),
      outcome: res.headers.get('x-generation'),
    };
  } catch {
    return null;
  }
}

/** What someone's own words ask for (`/api/ask`): `ask` is null when they say nothing to look for. Null when it could not be asked. */
export async function askFor(question: string): Promise<{ ask: Ask | null } | null> {
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (!res.ok || res.headers.get('x-generation') !== 'model') return null;
    return (await res.json()) as { ask: Ask | null };
  } catch {
    return null;
  }
}

/** What each menu line tastes most like (`/api/menu/read`): slugs, closest first, none where nobody could say. Null when it could not be asked. */
export async function readMenu(lines: readonly string[]): Promise<string[][] | null> {
  try {
    const res = await fetch('/api/menu/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines }),
    });
    const data = res.ok ? await res.json() : null;
    return Array.isArray(data?.like) ? data.like : null;
  } catch {
    return null;
  }
}
