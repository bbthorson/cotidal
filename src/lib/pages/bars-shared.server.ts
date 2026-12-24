import type { Account, oauthSession } from '../atproto/session';

/** What each of the `/bars` actions is given, and how it answers. */

export type Member = Extract<Account, { kind: 'member' }>;
export type Session = NonNullable<Awaited<ReturnType<typeof oauthSession>>>;

export interface Notice {
  tone: 'alert' | 'status';
  text: string;
}

export const seeOther = (location: string) => new Response(null, { status: 303, headers: { Location: location } });
