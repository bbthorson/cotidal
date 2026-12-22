import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publishVenueAndMenu } from '@/lib/atproto/venue-publish';

const { getRecord, createRecord, putRecord } = vi.hoisted(() => ({
  getRecord: vi.fn(), createRecord: vi.fn(), putRecord: vi.fn(),
}));
vi.mock('@atproto/api', () => ({
  Agent: class {
    com = { atproto: { repo: { getRecord, createRecord, putRecord } } };
  },
}));

const did = 'did:plc:bar111111111111111111111';
const session = { did } as Parameters<typeof publishVenueAndMenu>[0];
const currentMenu = { name: 'Current menu', uri: `at://${did}/app.cotidal.menu/3k2a` };
const venueUri = `at://${did}/app.cotidal.venue/self`;
const original = { $type: 'app.cotidal.venue', name: 'Test bar', currentMenu, createdAt: '2026-10-01T00:00:00.000Z' };

describe('publishing a venue with an existing menu', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getRecord.mockResolvedValue({ data: { value: original, cid: 'previous' } });
    putRecord.mockResolvedValue({ data: { uri: venueUri } });
  });

  it.each([undefined, '  '])('keeps the live menu on an hours-only edit (%s)', async (menuLines) => {
    const result = await publishVenueAndMenu(session, { name: 'Test bar', hours: '5–10 pm', menuLines });
    expect(createRecord).not.toHaveBeenCalled();
    expect(putRecord).toHaveBeenCalledWith(expect.objectContaining({
      swapRecord: 'previous',
      record: expect.objectContaining({ hours: '5–10 pm', currentMenu }),
    }));
    expect(result).toEqual({ venueUri, menuUri: null });
  });

  it('removes the pointer only on explicit clear, with no menu record deleted', async () => {
    await publishVenueAndMenu(session, { name: 'Test bar', menuStyle: 'bespoke', menuLines: null });
    expect(createRecord).not.toHaveBeenCalled();
    expect(putRecord.mock.calls[0][0].record).not.toHaveProperty('currentMenu');
  });

  it('points at a new snapshot if the bar publishes one', async () => {
    const uri = `at://${did}/app.cotidal.menu/3k3a`;
    const cid = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    createRecord.mockResolvedValueOnce({ data: { uri, cid } });
    const result = await publishVenueAndMenu(session, { name: 'Test bar', menuTitle: 'Winter', menuLines: 'Negroni' });
    expect(putRecord).toHaveBeenCalledWith(expect.objectContaining({
      record: expect.objectContaining({ currentMenu: { uri, cid, name: 'Winter' } }),
    }));
    expect(result.menuUri).toBe(uri);
  });
});
