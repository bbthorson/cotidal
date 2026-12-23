/**
 * What this device holds, said to the server in cookies that carry presence only:
 * a coordinate, and answers not yet saved.
 *
 * A guest's palate lives only in the browser (`device-store.ts`), so without
 * this the server could not tell a returning guest from a stranger, and `/`
 * would have to ship a script to find out. The cookie carries presence only,
 * never the coordinate: its value is `1` or it is absent. It is written and
 * cleared beside the profile, by `device-store.ts` alone; the server reads it
 * (`hasDeviceCoordinate`) to choose between the front door and the app.
 */
export const COORDINATE_COOKIE = 'cotidal_coordinate';

/** A year: as long as a guest's coordinate is likely to sit on the device. */
const MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Whether this device holds a finished quiz that has not reached a member's
 * account: presence only, as above, so signing out can ask before losing it.
 */
export const UNSAVED_COOKIE = 'cotidal_unsaved';

const presenceCookie = (name: string) => (present: boolean): string =>
  present ? `${name}=1; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax` : `${name}=; Path=/; Max-Age=0; SameSite=Lax`;

/** The `document.cookie` assignments that mark (or unmark) this device. */
export const coordinateCookie = presenceCookie(COORDINATE_COOKIE);
export const unsavedCookie = presenceCookie(UNSAVED_COOKIE);

/**
 * Whether the reader has a taste to draw: a member (the session says so) or a
 * device that holds a coordinate. Decides the front door against the app
 * (`src/pages/index.astro`) and whether a page asks for a coordinate
 * (`MapPage`, a bar's page). A prerendered page (`unknown`) cannot know.
 */
export function readerHasTaste(account: { kind: 'member' | 'guest' | 'unknown' }, cookieHeader: string | null): boolean | null {
  if (account.kind === 'unknown') return null;
  return account.kind === 'member' || hasDeviceCoordinate(cookieHeader);
}

const says = (name: string, cookieHeader: string | null): boolean =>
  (cookieHeader ?? '').split(';').some((part) => {
    const [key, ...rest] = part.trim().split('=');
    return key === name && rest.join('=') === '1';
  });

/** Whether a request's `Cookie` header says this device holds a coordinate. */
export const hasDeviceCoordinate = (cookieHeader: string | null) => says(COORDINATE_COOKIE, cookieHeader);
/** Whether it says this device holds answers an account has not got yet. */
export const hasUnsavedAnswers = (cookieHeader: string | null) => says(UNSAVED_COOKIE, cookieHeader);
