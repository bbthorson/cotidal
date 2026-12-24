import { getAuth } from '@/lib/atproto/auth';
import { apiErrors } from '@/lib/copy';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' };
type Route = 'GET /api/me' | 'GET /api/me/pours' | 'POST /api/me/palate' | 'POST /api/me/elicitation' | 'POST /api/me/answers' | 'POST /api/me/pours' | 'POST /api/me/recollections' | 'POST /api/me/photos';
type Outcome = 'ok' | 'empty' | 'signed-out' | 'unavailable' | 'invalid' | 'account-mismatch' | 'denied' | 'conflict' | 'write-failed';
type Stage = 'session' | 'palate' | 'quiz' | 'pours' | 'recollections';

/** One bounded event per response. Never pass request data or an upstream error to the logger. */
export function respond(route: Route, outcome: Outcome, status: number, body: unknown, stages?: readonly Stage[]): Response {
  const event = { event: 'cotidal.account_api', route, outcome, status, ...(stages?.length ? { stages } : {}) };
  if (status >= 500) console.warn(event);
  else console.info(event);
  return new Response(JSON.stringify(body), { status, headers });
}

export const fail = (route: Route, outcome: Outcome, status: number, error: string, stages?: readonly Stage[]) =>
  respond(route, outcome, status, { success: false, error }, stages);

export async function readJson<T = unknown>(request: Request, route: Route): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  try {
    return { ok: true, data: (await request.json()) as T };
  } catch {
    return { ok: false, response: fail(route, 'invalid', 400, apiErrors.invalidRequest) };
  }
}

export function accountLimit(url: URL): number {
  const n = Number(url.searchParams.get('limit'));
  return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.floor(n)) : 50;
}

/** The auth package returns null when a token restore fails, even if a valid local session exists. */
export async function accountSession(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return { kind: 'signed-out' } as const;
    const session = await auth.getOAuthSession(request);
    if (session) return { kind: 'ready', session } as const;
    return { kind: await auth.getUser(request) ? 'unavailable' : 'signed-out' } as const;
  } catch {
    return { kind: 'unavailable' } as const;
  }
}

export function accountReadFailed(route: Route, stages: readonly Stage[]): Response {
  return respond(route, 'unavailable', 503, { status: 'unavailable', error: apiErrors.accountUnavailable }, stages);
}

export function accountWriteFailed(route: Route, kind: 'signed-out' | 'unavailable'): Response {
  return kind === 'signed-out'
    ? fail(route, 'signed-out', 401, apiErrors.notConnected, ['session'])
    : fail(route, 'unavailable', 503, apiErrors.accountUnavailable, ['session']);
}
