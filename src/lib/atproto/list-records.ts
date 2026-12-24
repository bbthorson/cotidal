import { Agent, AtUri } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';

/** A list of records, a page at a time, until the server has no more. Stop early by leaving the loop. */
export async function* recordPages<T>(read: (cursor?: string) => Promise<{ records: T[]; cursor?: string }>): AsyncGenerator<T[]> {
  let cursor: string | undefined;
  do {
    const page = await read(cursor);
    yield page.records;
    cursor = page.records.length > 0 ? page.cursor : undefined;
  } while (cursor);
}

/** One page of a collection in the member's own repository: newest first by default, and reversing would read the oldest. */
export async function ownPage(agent: Agent, repo: string, collection: string, limit: number, cursor?: string) {
  const { data } = await agent.com.atproto.repo.listRecords({ repo, collection, limit, cursor });
  return { records: data.records.map(({ uri, value }) => ({ rkey: new AtUri(uri).rkey, value })), cursor: data.cursor };
}

/** A record in the member's own repository, by its key. */
export interface OwnRecord {
  collection: string;
  rkey: string;
  value: unknown;
}

/** Every record the member has in one collection, readable or not: what clearing it removes. */
export async function listOwn(session: OAuthSession, collection: string): Promise<OwnRecord[]> {
  const agent = new Agent(session);
  const out: OwnRecord[] = [];
  for await (const page of recordPages((cursor) => ownPage(agent, session.did, collection, 100, cursor))) {
    out.push(...page.map((record) => ({ collection, ...record })));
  }
  return out;
}
