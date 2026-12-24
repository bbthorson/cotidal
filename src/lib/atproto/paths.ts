/**
 * Where `@bbthorson/atproto-cf-auth`'s routes are mounted. Shared by the server
 * (`auth.ts`), the island (`use-atproto.ts`) and the landing form, so it lives
 * apart from the server module the browser must not import.
 */
export const AUTH_BASE_PATH = '/api/auth/atproto';

/**
 * The path of someone's public map. DIDs are permanent; handles read better.
 * Both are left unescaped: `parseActor` (public-read.ts) admits only URL-safe characters, and
 * `/p/did%3Aplc%3A…` is not a link anyone would recognise.
 */
export function publicMapPath(actor: string): string {
  return `/p/${actor}`;
}

/** Pass only an actor from the public reader, which verifies the handle in both directions. */
export function publicMapLinks(did: string, verifiedActor?: { did: string; handle: string | null } | null) {
  const permanent = publicMapPath(did);
  const readable = verifiedActor?.did === did && verifiedActor.handle ? publicMapPath(verifiedActor.handle) : permanent;
  return { readable, permanent };
}

/**
 * Where a form sign-out lands, and the marker every island looks for to
 * clear this device's copy of the coordinate (`useAccountOnDevice`).
 */
export const SIGNED_OUT_PARAM = 'signed_out';
export const signedOutPath = `/?${SIGNED_OUT_PARAM}=1`;

/** Signing out over the question `/sign-out` asks. */
export const SIGN_OUT_ANYWAY_PARAM = 'anyway';
export const signOutAnywayPath = `${AUTH_BASE_PATH}/logout?${SIGN_OUT_ANYWAY_PARAM}=1`;

/**
 * The questions' page (`src/pages/questions.astro`). `?startover=1` on it (from
 * Reset your taste) places a new coordinate in place of the one there, and
 * clears this device's first.
 */
export const QUESTIONS_PATH = '/questions';
export const START_OVER_PARAM = 'startover';
export const startOverPath = `${QUESTIONS_PATH}?${START_OVER_PARAM}=1`;

/**
 * Rating several drinks you already know, from memory (`KnownDrinks`): `?known=1` on `/`, or
 * `?known=<slug>,<slug>` for the ones a chat listed. Read and written in `src/lib/pours/known-draft.ts`.
 */
export const KNOWN_PARAM = 'known';

/** The map straight after the questions placed someone (`?placed=1`): their picks, and once, an ask to rate a couple of drinks from memory. */
export const PLACED_PARAM = 'placed';

/** A guest's pours, a state of the card (`?pours=1`); a member's are on their own link (`poursHref`, `src/lib/site-nav.ts`). */
export const POURS_PARAM = 'pours';
/** With this value it opens on resetting a guest's taste; a member's is `/reset`. */
export const POURS_RESET = 'reset';

/**
 * Rating a pour is a sheet over an app page, not a page of its own. A URL asks
 * for it with `?rate=<drink>` (an empty value opens on the drink closest to
 * you) or `?draft=1&drink=…` (pour-draft.ts), on Compass or Your map. A link made
 * outside the app — a chat assistant's draft — lands on Your map, where the pour
 * is kept.
 */
export const RATE_PARAM = 'rate';
export const RATE_LANDING_PATH = '/';

/** The map, with the menu left open on this device open again (`arrivalFor`): where the questions finish when they were opened from one. */
export const RESUME_PARAM = 'resume';
