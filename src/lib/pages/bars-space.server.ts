import { getAuth } from '../atproto/auth';
import {
  addStaff,
  openBarSpace,
  readBarSpace,
  removeStaff,
  type BarSpaceState,
  type BarSpaceStore,
  type OpenBarSpaceResult,
  type StaffChangeResult,
} from '../atproto/bar-space.server';
import { parseActor, resolvePublicRepo } from '../atproto/public-read';
import { VENUE_BAR_SCOPE } from '../atproto/spaces';
import { barSpace as spaceCopy, publicSafety } from '../copy';
import { logError } from '../log';
import { barsHref, sharedPoursHref } from '../site-nav';
import type { Member, Notice } from './bars-shared.server';

/** A bar's space and its staff, at `/bars#space`: opening it, changing who may read it, and how it stands. */

export const SPACE_INTENTS = ['space', 'staff-add', 'staff-remove'];

/** Opening the space, said. */
function openedNotice(result: Exclude<OpenBarSpaceResult, 'no-grant'>): Notice {
  if (result === 'opened') return { tone: 'status', text: spaceCopy.opened };
  return { tone: 'alert', text: result === 'no-venue' ? spaceCopy.noVenue : spaceCopy.unsupported };
}

/** A staff change, said; `label` names who was added. */
function staffNotice(result: Exclude<StaffChangeResult, 'no-grant'>, label: string): Notice {
  switch (result) {
    case 'added':
      return { tone: 'status', text: spaceCopy.staffAdded(label) };
    case 'removed':
      return { tone: 'status', text: spaceCopy.staffRemoved };
    case 'no-space':
      return { tone: 'alert', text: spaceCopy.staffNeedsSpace };
    case 'refused':
      return { tone: 'alert', text: spaceCopy.staffRefused };
    default:
      return { tone: 'alert', text: spaceCopy.staffInvalid };
  }
}

/** Off to sign in again asking for `VENUE_BAR_SCOPE`, then back to `#space`; `null` if it couldn't start. */
async function stepUp(request: Request, did: string): Promise<Response | null> {
  const auth = await getAuth();
  const started = auth ? await auth.authorize(request, { handle: did, extraScope: VENUE_BAR_SCOPE, returnTo: `${barsHref}#space` }) : null;
  if (started?.ok) {
    const headers = new Headers({ Location: started.url });
    for (const cookie of started.cookies) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 303, headers });
  }
  if (started) logError(`Could not start the bar-scope sign-in (${started.error})`, started.cause);
  return null;
}

interface SpaceOutcome {
  response?: Response;
  notice?: Notice;
  /** The staff field as it should read afterwards. */
  staffInput: string;
}

/** `intent=space`, `staff-add` or `staff-remove`. */
export async function handleSpaceIntent(
  request: Request,
  member: Member,
  store: BarSpaceStore,
  intent: string,
  form: FormData
): Promise<SpaceOutcome> {
  const needsGrant = async (): Promise<SpaceOutcome> => {
    const response = await stepUp(request, member.did);
    return response ? { response, staffInput } : { notice: { tone: 'alert', text: spaceCopy.signInFailed }, staffInput };
  };
  let staffInput = '';
  try {
    if (intent === 'space') {
      const result = await openBarSpace(store);
      return result === 'no-grant' ? await needsGrant() : { notice: openedNotice(result), staffInput };
    }
    let staffDid: string | null = null;
    let staffLabel = '';
    if (intent === 'staff-add') {
      staffInput = String(form.get('staff') ?? '').trim().slice(0, 253);
      const actor = parseActor(staffInput);
      const found = actor ? await resolvePublicRepo(actor) : null;
      if (found?.status !== 'ok') {
        return { notice: { tone: 'alert', text: found?.status === 'unavailable' ? spaceCopy.staffLookupFailed : spaceCopy.staffNotFound }, staffInput };
      }
      staffDid = found.actor.did;
      staffLabel = found.actor.handle ? `@${found.actor.handle}` : publicSafety.unidentified;
    } else {
      staffDid = String(form.get('did') ?? '').trim();
      if (!staffDid) return { staffInput };
    }
    const result = intent === 'staff-add' ? await addStaff(store, staffDid) : await removeStaff(store, staffDid);
    if (result === 'no-grant') return await needsGrant();
    return { notice: staffNotice(result, staffLabel), staffInput: result === 'added' ? '' : staffInput };
  } catch (e) {
    logError('Could not change the bar space', e);
    return { notice: { tone: 'alert', text: spaceCopy.failed }, staffInput };
  }
}

/** The space section as it stands, after any change: its state, and the staff by handle. */
export async function readSpaceSection(member: Member | null, store: BarSpaceStore | null) {
  let spaceState: BarSpaceState | null = null;
  if (store) {
    try {
      spaceState = await readBarSpace(store);
    } catch (e) {
      logError('Could not read the bar space', e);
    }
  }
  // A DID stands in when a handle doesn't resolve.
  const staffRows =
    spaceState?.status === 'open' && spaceState.manage
      ? await Promise.all(
          spaceState.staff.map(async (m) => {
            const found = await resolvePublicRepo(m.did).catch(() => null);
            return { did: m.did, label: found?.status === 'ok' && found.actor.handle ? `@${found.actor.handle}` : publicSafety.unidentified };
          })
        )
      : [];
  // Staff name the bar they read by its handle, if it has one.
  const staffLink =
    member && spaceState?.status === 'open' ? `${sharedPoursHref}?bar=${encodeURIComponent(member.handle ?? member.did)}` : null;
  return { spaceState, staffRows, staffLink };
}
