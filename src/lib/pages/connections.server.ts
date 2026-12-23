import { connections as copy } from '../copy';
import { getAuth } from '../atproto/auth';
import { AUTH_BASE_PATH, signedOutPath } from '../atproto/paths';
import { FEED_SCOPES, beginConsent, canPostToFeed } from '../atproto/consent';
import { oauthSession } from '../atproto/session';
import { authorizeContext } from '../mcp/authorize-context.server';
import { disconnectAssistant, listAssistants, type ConnectedAssistant } from '../connections/assistants.server';
import { logError } from '../log';

export interface MemberAccount {
  did: string;
  handle: string | null;
}

/**
 * Handle POST form actions on `/connections` (disconnecting an assistant, allowing
 * posting, revoking Cotidal's access) and return the Post/Redirect/Get target path.
 */
export async function handleConnectionsPost(request: Request, url: URL, account: MemberAccount): Promise<string | Response> {
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const intent = form?.get('intent');
  if (intent === 'revoke') {
    // A collapsed disclosure is not confirmation. Require the explicit form choice too.
    if (form?.get('confirmRevoke') !== 'yes') return '/connections?revokefailed=1#access';
    try {
      const session = await oauthSession(request);
      const auth = await getAuth();
      if (!session || session.did !== account.did || !auth) return '/connections?revokefailed=1#access';
      const context = await authorizeContext(url);
      const grants = context ? await listAssistants(context.oauth, account.did) : [];
      if (context) for (const grant of grants) await disconnectAssistant(context.oauth, account.did, grant.grantId);
      await session.signOut();
      const logout = await auth.handle(new Request(new URL(`${AUTH_BASE_PATH}/logout`, url), {
        method: 'POST',
        headers: { Cookie: request.headers.get('Cookie') ?? '' },
      }));
      if (!logout || (logout.status !== 204 && logout.status !== 303)) return '/connections?revokefailed=1#access';
      const headers = new Headers(logout.headers);
      headers.set('Location', signedOutPath);
      return new Response(null, { status: 303, headers });
    } catch (error) {
      logError('Could not revoke Cotidal access', error);
      return '/connections?revokefailed=1#access';
    }
  }
  if (intent === 'posting') {
    try {
      const session = await oauthSession(request);
      const auth = await getAuth();
      const response = session && session.did === account.did && auth
        ? await beginConsent(auth, request, session, FEED_SCOPES, '/connections?postingallowed=1#posting')
        : null;
      return response ?? '/connections?postingfailed=1#posting';
    } catch (e) {
      logError('Could not ask to post', e);
      return '/connections?postingfailed=1#posting';
    }
  }

  if (intent !== 'disconnect') return '/connections';
  let outcome = 'disconnected';
  try {
    const context = await authorizeContext(url);
    if (!context) throw new Error('Assistants are off here');
    await disconnectAssistant(context.oauth, account.did, String(form?.get('grant') ?? ''));
  } catch (e) {
    logError('Could not disconnect an assistant', e);
    outcome = 'failed';
  }
  return `/connections?${outcome}=1#assistants`;
}

/**
 * Load all server-side view data for `/connections`.
 */
export async function loadConnectionsPage(request: Request, url: URL, account: MemberAccount) {
  const context = await authorizeContext(url);
  let assistants: ConnectedAssistant[] | null = null;
  let listFailed = false;
  if (context) {
    try {
      assistants = await listAssistants(context.oauth, account.did);
    } catch (e) {
      logError('Could not list connected assistants', e);
      listFailed = true;
    }
  }

  const has = (key: string) => url.searchParams.has(key);
  const session = await oauthSession(request);
  const mayPost = session ? await canPostToFeed(session, { photo: true }) : null;

  return {
    assistantsEnabled: !!context,
    assistants,
    listFailed,
    assistantNotice: has('disconnected') ? copy.disconnected : has('failed') ? copy.disconnectFailed : null,
    // Offered only while it is not allowed: once it is, there is nothing to decide.
    asksToPost: mayPost === false,
    postingNotice: has('postingfailed')
      ? { text: copy.postingFailed, error: true }
      : has('postingallowed') && mayPost
        ? { text: copy.postingAllowed, error: false }
        : null,
    revokeFailed: has('revokefailed'),
  };
}
