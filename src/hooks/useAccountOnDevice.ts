import { useEffect, useState } from 'react';
import { createRecentAccounts } from '@bbthorson/atproto-cf-auth/client';
import { SIGNED_OUT_PARAM } from '@/lib/atproto/paths';
import { forgetDevice } from '@/lib/device-store';
import { takeParam } from '@/lib/utils';

/**
 * What signing in and out leave on this device. Who is signed in is not
 * decided here: the server says (`accountFor`), and the page passes it down.
 *
 * - A member is remembered, so `/sign-in` offers them in one tap. That list is
 *   kept apart from `device-store.ts`, so signing out leaves it.
 * - `?signed_out=1`: a form sign-out landed here (`signedOutPath`), so the
 *   device's copy of the taste is forgotten. Call this in a component above
 *   whatever reads the device: it forgets in render, before those first reads.
 */
export function useAccountOnDevice(signInEnabled: boolean, member: { did: string; handle: string | null } | null) {
  useState(() => {
    if (takeParam(SIGNED_OUT_PARAM)) forgetDevice();
  });

  const did = member?.did;
  const handle = member?.handle ?? undefined;
  useEffect(() => {
    if (signInEnabled && did) void createRecentAccounts().remember({ did, handle });
  }, [signInEnabled, did, handle]);
}
