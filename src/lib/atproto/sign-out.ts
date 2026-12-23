import { hasUnsavedAnswers } from '../device-presence';
import { SIGN_OUT_ANYWAY_PARAM, signedOutPath } from './paths';

/**
 * The menu's Sign out is a form post to the auth package's `logout`, which
 * answers 303 to the app. Pure, so it can be tested without a session.
 */
export function isFormSignOut(request: Request, response: Response): boolean {
  return (
    request.method === 'POST' &&
    new URL(request.url).pathname.endsWith('/logout') &&
    response.status === 303
  );
}

/**
 * A form sign-out lands on Compass marked as signed out, so the island there
 * clears this device's copy of the coordinate: signing out should leave
 * nothing of yours behind on a shared device. The cleared session cookie the
 * package set is kept.
 */
export function toSignedOut(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('location', signedOutPath);
  return new Response(null, { status: 303, headers });
}

/**
 * Whether to ask before signing out (`/sign-out`): this device holds a finished
 * quiz that has not reached the account, and signing out clears it.
 */
export function asksFirst(request: Request): boolean {
  const url = new URL(request.url);
  return (
    request.method === 'POST' &&
    url.pathname.endsWith('/logout') &&
    !url.searchParams.has(SIGN_OUT_ANYWAY_PARAM) &&
    hasUnsavedAnswers(request.headers.get('cookie'))
  );
}
