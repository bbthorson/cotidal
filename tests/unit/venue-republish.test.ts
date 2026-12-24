import { beforeEach, describe, expect, it, vi } from 'vitest';
import { menuLinesOf, publishVenueAndMenu, readOwnBar, type PublishVenueInput } from '@/lib/atproto/venue-publish';
import { savedValues } from '@/lib/pages/bars-claim.server';

/**
 * A bar saving its form again, against a repository kept in memory: only what
 * it changed changes.
 */
const repo = vi.hoisted(() => ({ records: new Map<string, { value: Record<string, unknown>; cid: string }>(), created: 0, down: false }));
vi.mock('@atproto/api', () => ({
  Agent: class {
    com = {
      atproto: {
        repo: {
          getRecord: async ({ collection, rkey }: { collection: string; rkey: string }) => {
            if (repo.down) throw new Error('down');
            const found = repo.records.get(`${collection}/${rkey}`);
            if (!found) throw Object.assign(new Error('missing'), { error: 'RecordNotFound' });
            return { data: found };
          },
          createRecord: async ({ repo: did, collection, record }: { repo: string; collection: string; record: Record<string, unknown> }) => {
            const rkey = `3k${++repo.created}a`;
            repo.records.set(`${collection}/${rkey}`, { value: record, cid: MENU_CID });
            return { data: { uri: `at://${did}/${collection}/${rkey}`, cid: MENU_CID } };
          },
          putRecord: async ({ collection, rkey, record, swapRecord }: { collection: string; rkey: string; record: Record<string, unknown>; swapRecord: string | null }) => {
            const key = `${collection}/${rkey}`;
            if ((repo.records.get(key)?.cid ?? null) !== swapRecord) throw new Error('InvalidSwap');
            repo.records.set(key, { value: record, cid: `${swapRecord ?? 'v'}+` });
            return { data: {} };
          },
        },
      },
    };
  },
}));
const MENU_CID = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const session = { did: 'did:plc:bar111111111111111111111' } as Parameters<typeof publishVenueAndMenu>[0];
const VENUE = 'app.cotidal.venue/self';
const venue = () => repo.records.get(VENUE)!.value;
const revision = () => repo.records.get(VENUE)?.cid ?? null;
const LINES = '## Cold and bright\nGimlet — gin, lime cordial $15\nDaiquiri $14.50\n\n## Dark\nNegroni';
const address = { street: '134 Eldridge St', locality: 'New York', region: 'NY', postalCode: '10002', country: 'us' };
const first: PublishVenueInput = { name: 'Attaboy', hours: '5–10 pm', menuTitle: 'Winter', menuLines: LINES, address };

beforeEach(async () => {
  repo.records.clear();
  repo.created = 0;
  repo.down = false;
  await publishVenueAndMenu(session, first, null, new Date('2026-10-01T00:00:00Z'));
});

describe('publishing a bar', () => {
  it('needs no website, and keeps sections, prices and the address', () => {
    expect(venue()).not.toHaveProperty('website');
    expect(venue().location).toEqual({ $type: 'community.lexicon.location.address', street: '134 Eldridge St', locality: 'New York', region: 'NY', postalCode: '10002', country: 'US' });
    expect(repo.records.get('app.cotidal.menu/3k1a')?.value.sections).toEqual([
      {
        name: 'Cold and bright',
        items: [
          { drink: { name: 'Gimlet' }, description: 'gin, lime cordial', price: { amount: 1500, currency: 'USD' } },
          { drink: { name: 'Daiquiri' }, price: { amount: 1450, currency: 'USD' } },
        ],
      },
      { name: 'Dark', items: [{ drink: { name: 'Negroni' } }] },
    ]);
  });

  it('opens the form with what was saved, and saving that again writes no new menu', async () => {
    const saved = savedValues(await readOwnBar(session))!;
    expect(saved).toMatchObject({ name: 'Attaboy', hours: '5–10 pm', street: '134 Eldridge St', country: 'US', menuTitle: 'Winter', menuLines: LINES, revision: 'v+' });
    const before = venue();
    // A browser posts a textarea's lines with carriage returns.
    expect(await publishVenueAndMenu(session, { ...first, menuLines: saved.menuLines.replace(/\n/g, '\r\n') }, revision())).toBe('published');
    expect(venue()).toEqual(before);
    expect(repo.created).toBe(1);
  });

  it('keeps what the form does not show', async () => {
    const extras = { look: { color: { r: 1, g: 2, b: 3 } }, sharedPours: true, fromAnotherApp: 'kept' };
    repo.records.set(VENUE, { value: { ...venue(), ...extras }, cid: 'v2' });
    await publishVenueAndMenu(session, { ...first, hours: 'Closed Mondays' }, 'v2');
    expect(venue()).toMatchObject({ ...extras, hours: 'Closed Mondays', createdAt: '2026-10-01T00:00:00.000Z' });
  });

  it('takes off what was emptied, and keeps the old menu’s record', async () => {
    await publishVenueAndMenu(session, { name: 'Attaboy' }, revision());
    for (const field of ['hours', 'location', 'currentMenu']) expect(venue()).not.toHaveProperty(field);
    expect(repo.records.has('app.cotidal.menu/3k1a')).toBe(true);
  });

  it('leaves a map point from another app where it was', async () => {
    const location = { $type: 'community.lexicon.location.geo', latitude: '40.7', longitude: '-73.9' };
    repo.records.set(VENUE, { value: { ...venue(), location }, cid: 'v2' });
    await publishVenueAndMenu(session, { name: 'Attaboy' }, 'v2');
    expect(venue().location).toEqual(location);
  });

  it('publishes a changed menu as a new snapshot', async () => {
    await publishVenueAndMenu(session, { ...first, menuLines: 'Negroni $16' }, revision());
    expect(venue().currentMenu).toMatchObject({ name: 'Winter', uri: `at://${session.did}/app.cotidal.menu/3k2a` });
    expect(repo.records.has('app.cotidal.menu/3k1a')).toBe(true);
  });

  it('a bespoke bar shows no menu', async () => {
    await publishVenueAndMenu(session, { ...first, menuStyle: 'bespoke' }, revision());
    expect(venue()).not.toHaveProperty('currentMenu');
  });

  it('writes nothing over a change made since the form was opened, or when the bar can’t be read', async () => {
    const before = venue();
    expect(await publishVenueAndMenu(session, { name: 'Attaboy', menuLines: 'Negroni' }, 'older')).toBe('changed');
    repo.down = true;
    await expect(publishVenueAndMenu(session, { name: 'Attaboy' }, revision())).rejects.toThrow();
    expect(venue()).toEqual(before);
    expect(repo.created).toBe(1);
  });
});

it('a menu written by another app still reads as lines', () => {
  expect(menuLinesOf({ sections: [{ items: [{ drink: { name: 'House\nPunch' }, description: 'rum,\n tea', price: { amount: 900, currency: 'GBP' } }] }] })).toBe('House Punch — rum, tea £9');
});
