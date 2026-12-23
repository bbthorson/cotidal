import { AUTH_ERROR_PARAM, type AtprotoAuth, type OAuthSession, type User } from '@bbthorson/atproto-cf-auth/server';
import { AUTH_BASE_PATH } from '../../src/lib/atproto/paths';
import { samplePerson } from '../../src/lib/atproto/sample-people';
import { SIGN_IN_SCOPE } from '../../src/lib/atproto/auth';
import { PATRON_BAR_SCOPE } from '../../src/lib/atproto/spaces';
import { practiceRepository, type PracticeRepository } from './repository';

/**
 * Sign-in as one of the made-up people (`sample-people.ts`), with no password
 * and no network. Every sign-in is its own copy of their records, so what one
 * browser changes no other sees, and signing in again starts over.
 */
export * from '../../src/lib/atproto/auth';

const COOKIE = 'bsky_sid';

interface Practice {
  user: User;
  scope: string;
  repository: PracticeRepository;
}
const sessions = new Map<string, Practice>();

function start(id: string): Practice | null {
  const sample = samplePerson(id.split('~')[0]);
  if (!sample) return null;
  const practice = {
    user: { did: sample.person.did, handle: sample.handle, signedInAt: new Date().toISOString() },
    scope: `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}`,
    repository: practiceRepository(sample.person),
  };
  sessions.set(id, practice);
  return practice;
}

function current(request: Request): Practice | null {
  const id = new RegExp(`(?:^|; )${COOKIE}=([^;]+)`).exec(request.headers.get('cookie') ?? '')?.[1];
  // The dev server forgets when it restarts: the cookie says who to start again as.
  return id ? (sessions.get(id) ?? start(id)) : null;
}

function sessionOf(practice: Practice): OAuthSession {
  const session = {
    did: practice.user.did,
    sub: practice.user.did,
    getTokenInfo: async () => ({ scope: practice.scope }),
    signOut: async () => {},
    fetchHandler: (path: string, init?: RequestInit) => practice.repository.fetch(path, init),
  };
  return session as unknown as OAuthSession;
}

const authorize: AtprotoAuth['authorize'] = async (request, input) => {
  const signedIn = current(request);
  const url = input.returnTo ?? '/';
  // Asked again for one more permission: given, and nothing starts over.
  if (signedIn && input.handle === signedIn.user.did) {
    if (input.extraScope) signedIn.scope += ` ${input.extraScope}`;
    return { ok: true, url, cookies: [] };
  }
  const sample = samplePerson(input.handle ?? '');
  if (!sample) return { ok: false, error: 'handle_not_found', status: 404 };
  const id = `${sample.handle}~${crypto.randomUUID()}`;
  start(id);
  return { ok: true, url, cookies: [`${COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax`] };
};

async function handle(request: Request): Promise<Response | null> {
  const route = `${request.method} ${new URL(request.url).pathname.slice(AUTH_BASE_PATH.length)}`;
  const type = request.headers.get('content-type') ?? '';
  const form = !type.includes('application/json');
  if (route === 'GET /session') {
    const user = current(request)?.user;
    return Response.json(user ? { authenticated: true, user } : { authenticated: false });
  }
  if (route === 'POST /logout') {
    return new Response(null, { status: form ? 303 : 204, headers: { Location: '/', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0` } });
  }
  if (route !== 'POST /login') return null;
  const fields = form ? Object.fromEntries(await request.formData()) : ((await request.json()) as Record<string, unknown>);
  const returnTo = typeof fields.returnTo === 'string' && /^\/(?!\/)/.test(fields.returnTo) ? fields.returnTo : undefined;
  const result = await authorize(request, { handle: String(fields.handle ?? ''), returnTo });
  if (!result.ok) {
    return form
      ? new Response(null, { status: 303, headers: { Location: `/sign-in?${AUTH_ERROR_PARAM}=${result.error}` } })
      : Response.json({ error: result.error }, { status: result.status });
  }
  const headers = { 'Set-Cookie': result.cookies[0] ?? '' };
  return form ? new Response(null, { status: 303, headers: { ...headers, Location: result.url } }) : Response.json({ url: result.url }, { headers });
}

const practiceAuth = {
  authorize,
  handle,
  getUser: async (request: Request) => current(request)?.user ?? null,
  getOAuthSession: async (request: Request) => {
    const practice = current(request);
    return practice && sessionOf(practice);
  },
} as unknown as AtprotoAuth;

export const getAuth = async (): Promise<AtprotoAuth | null> => practiceAuth;
export const signInEnabled = async () => true;
