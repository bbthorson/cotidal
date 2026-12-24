import type { z } from 'zod';
import type { UserProfile } from '@/lib/palate/profile';
import type { DynamicState, ElicitationRecord, PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { coordinateCookie, unsavedCookie } from '@/lib/device-presence';
import type { MenuReadings } from '@/lib/drinks/house-drink';
import type { BarAccount } from '@/lib/pours/pour-draft';
import { KeptAccountQuiz, KeptAnswers, KeptOpenBar, KeptPick, KeptPour, KeptProfile, KeptRecollection, KeptState } from './device-schema';

/**
 * Everything the app keeps on this device, and the one place that names it.
 * A guest's palate lives only here; a member's is a copy of their record.
 *
 * Storage can be missing (server render) or refuse (private browsing, a full
 * quota), so every read answers null and every write is best effort: losing
 * the device copy must never break the page. Nor may a damaged one: what is
 * read is checked (`device-schema.ts`), and what fails reads as not there.
 *
 * Whether a coordinate is here is also said to the server, in one cookie
 * (`device-presence.ts`), so `/` can open the app for someone who has one.
 * It follows the profile: written with it, cleared with it.
 */
const ACCOUNT_QUIZ_PREFIX = 'cotidal:quiz-pending:';
const ACCOUNT_PROFILE_PREFIX = 'cotidal:profile:';

const KEYS = {
  profile: 'user_profile',
  /** A finished quiz's answers, until they reach the user's repository. */
  pendingAnswers: 'pending_elicitation',
  /** A guest's filter state, so their steps shrink as pours accumulate. */
  guestState: 'palate_state',
  /** The drink picked on Compass, until it is rated (or set aside). Kept under its first name. */
  pick: 'open_order',
  /** The bar currently open on the map, kept until left or a few hours pass. */
  openBar: 'open_bar',
  /** A guest's pours, newest first, so Your map has them after a reload. */
  guestPours: 'guest_pours',
  /** Drinks a guest rated from memory, newest first, each drink once. */
  guestRecollections: 'guest_recollections',
  /** The latest finished quiz's answers, kept after they are written: where your track starts. */
  lastQuiz: 'last_quiz',
} as const;

function readRaw(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** What was saved, as it was saved, if it is what `schema` says; else null. */
function read<T>(key: string, schema: z.ZodType): T | null {
  const value = readRaw(key);
  return schema.safeParse(value).success ? (value as T) : null;
}

/** The entries of a saved list that are what `schema` says: one that is damaged does not lose the rest. */
function readList<T>(key: string, schema: z.ZodType): T[] {
  const value = readRaw(key);
  return Array.isArray(value) ? (value as unknown[]).filter((entry): entry is T => schema.safeParse(entry).success) : [];
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not kept on this device; the session carries on without it.
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was kept.
  }
}

function setCookie(cookie: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = cookie;
  } catch {
    // The server will show the front door, or not ask before a sign-out; nothing else depends on it.
  }
}
const markCoordinate = (present: boolean) => setCookie(coordinateCookie(present));
const markUnsaved = (present: boolean) => setCookie(unsavedCookie(present));

const profileKey = (did: string | null = null) => did ? ACCOUNT_PROFILE_PREFIX + did : KEYS.profile;
export const loadProfile = (did?: string | null) => read<UserProfile>(profileKey(did), KeptProfile);
export function saveProfile(profile: UserProfile, did?: string | null): void {
  write(profileKey(did), profile);
  markCoordinate(true);
}
export function clearProfile(did?: string | null): void {
  remove(profileKey(did));
  markCoordinate(false);
}
/** Make the cookie agree with what the device holds (a coordinate kept before the cookie existed, or storage cleared). */
export const syncCoordinateMark = (did?: string | null) => markCoordinate(loadProfile(did) !== null);

export const loadPendingAnswers = () => read<ElicitationRecord>(KEYS.pendingAnswers, KeptAnswers);
export const savePendingAnswers = (record: ElicitationRecord) => write(KEYS.pendingAnswers, record);
export const clearPendingAnswers = () => remove(KEYS.pendingAnswers);

/** A member's completed quiz that still needs one or both account writes. */
export interface PendingAccountQuiz {
  id: string;
  profile: UserProfile;
  answers: ElicitationRecord;
  /** They add to answers already in the account: the one write moves its palate too, so there is no other. */
  more?: boolean;
  palateSaved: boolean;
  answersSaved: boolean;
}

export const loadPendingAccountQuiz = (did: string) => read<PendingAccountQuiz>(ACCOUNT_QUIZ_PREFIX + did, KeptAccountQuiz);
export function keepPendingAccountQuiz(did: string, quiz: PendingAccountQuiz): boolean {
  const key = ACCOUNT_QUIZ_PREFIX + did;
  write(key, quiz);
  const kept = JSON.stringify(readRaw(key)) === JSON.stringify(quiz);
  if (kept) markUnsaved(true);
  return kept;
}
export function clearPendingAccountQuiz(did: string, id: string): void {
  const key = ACCOUNT_QUIZ_PREFIX + did;
  if (read<PendingAccountQuiz>(key, KeptAccountQuiz)?.id !== id) return;
  remove(key);
  markUnsaved(false);
}

export const loadLastQuiz = () => read<ElicitationRecord>(KEYS.lastQuiz, KeptAnswers);
export const clearLastQuiz = () => remove(KEYS.lastQuiz);
export const saveLastQuiz = (record: ElicitationRecord) => write(KEYS.lastQuiz, record);

export interface DrinkPick {
  drink: string;
  bar?: string;
  atHome?: boolean;
  /** Where the bar is, when it was picked from the map. */
  at?: { lat: number; lon: number };
  /** The bar's account, when it was picked from the bar's page. */
  account?: BarAccount;
  pickedAt: string;
}

export const loadPick = () => read<DrinkPick>(KEYS.pick, KeptPick);
export const savePick = (pick: DrinkPick) => write(KEYS.pick, pick);
export const clearPick = () => remove(KEYS.pick);

export interface OpenBar {
  name: string | null;
  at?: { lat: number; lon: number };
  osmId?: string;
  /** The bar's account, when opened from its page (`/v/<handle>`). */
  account?: BarAccount;
  /** The lines the bar put up itself (`Venue`). */
  published?: string[];
  /** Raw menu lines entered for this bar, so reopening restores its ranked menu. */
  lines: string[];
  /** What the lines our own code could not place were read as (`house-drink.ts`), so reopening does not ask again. */
  readings?: MenuReadings;
  /** Put away for the whole map: still offered, but a reload doesn't open it. */
  away?: true;
  openedAt: string;
}

export const loadOpenBar = () => read<OpenBar>(KEYS.openBar, KeptOpenBar);
export const saveOpenBar = (bar: OpenBar) => write(KEYS.openBar, bar);
export const clearOpenBar = () => remove(KEYS.openBar);

/** As many as a member's first page of pours (`getConnectedPours(50)`). */
const GUEST_POUR_LIMIT = 50;

export const loadGuestPours = () => readList<PourRecord>(KEYS.guestPours, KeptPour);
export const addGuestPour = (p: PourRecord) => write(KEYS.guestPours, [p, ...loadGuestPours()].slice(0, GUEST_POUR_LIMIT));
export const removeGuestPour = (p: PourRecord) => write(KEYS.guestPours, loadGuestPours().filter((k) => k.createdAt !== p.createdAt));
export const clearGuestPours = () => remove(KEYS.guestPours);

export const loadGuestRecollections = () => readList<RecollectionRecord>(KEYS.guestRecollections, KeptRecollection);
export const saveGuestRecollections = (all: readonly RecollectionRecord[]) => write(KEYS.guestRecollections, all);
export const clearGuestRecollections = () => remove(KEYS.guestRecollections);

export const loadGuestState = () => read<DynamicState>(KEYS.guestState, KeptState);
export const saveGuestState = (state: DynamicState) => write(KEYS.guestState, state);

/**
 * Forget this device's copy of the palate, after a sign-out: on a shared
 * device the next person should not find someone else's coordinate. It is
 * still on their account. For a guest, who has no other, this clears it all.
 */
export function forgetDevice(): void {
  Object.values(KEYS).forEach(remove);
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(ACCOUNT_QUIZ_PREFIX) || key?.startsWith(ACCOUNT_PROFILE_PREFIX)) remove(key);
    }
  } catch {
    // Storage can be unavailable.
  }
  markCoordinate(false);
  markUnsaved(false);
}
