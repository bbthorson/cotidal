import { describe, expect, it } from 'vitest';
import { publishElicitation } from '@/lib/atproto/elicitation-repo';
import { publishPalateProfile } from '@/lib/atproto/palate-repo';
import { createInitialBelief, answerQuestion, beliefToProfile, isComplete } from '@/lib/palate/belief-state';
import { selectNextQuestion } from '@/lib/palate/question-selector';
import { toElicitationRecord } from '@/lib/palate/elicitation';
import { encodePalate } from '@/lib/atproto/records';
import { derivePalateRecord } from '@/lib/palate/sensory';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const uri = `at://${did}/app.cotidal.palate/self`;
const cid = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
function result(body: unknown, status = 200) { return Response.json(body, { status }); }
function sim({readError, prior}: {readError?: string; prior?: unknown} = {}) {
  const seen: Array<{ method: string; body: any }> = [];
  const session = {did, fetchHandler: async (url: string, init?: RequestInit) => {
    const method = new URL(url, 'https://fixture.invalid').pathname.split('/').at(-1)!;
    seen.push({method, body: init?.body ? JSON.parse(await new Response(init.body).text()) : null});
    if (method.endsWith('.getRecord')) {
      if (readError) return result({error: readError, message: 'simulated read'}, 400);
      if (!prior) return result({error: 'RecordNotFound'}, 400);
      return result({ uri, cid, value: prior });
    }
    return result({uri, cid});
  }} as unknown as OAuthSession;
  return {session, seen};
}
function quiz(seed = 0) {
  let belief = createInitialBelief();
  const ids = new Set<string>();
  while (!isComplete(belief)) {
    const q = selectNextQuestion(belief, ids);
    if (!q) break;
    ids.add(q.id);
    belief = answerQuestion(belief, q, q.options[(seed + ids.size) % q.options.length]);
  }
  return {profile: beliefToProfile(belief), answers: toElicitationRecord(belief.responses)!};
}
describe('taste quiz save diagnosis', () => {
  it('accepts real generated quiz profile and answer payloads with a standard missing-record reply', async () => {
    for (let n = 0; n < 24; n++) {
      const {session, seen} = sim();
      const {profile, answers} = quiz(n);
      expect(answers).toBeTruthy();
      await expect(publishPalateProfile(session, profile)).resolves.toHaveProperty('uri', uri);
      await expect(publishElicitation(session, answers)).resolves.toHaveProperty('uri', uri);
      expect(seen.map(x=>x.method)).toEqual(['com.atproto.repo.getRecord','com.atproto.repo.putRecord','com.atproto.repo.createRecord']);
    }
  });
  it('updates a valid existing profile with compare-and-swap', async () => {
    const {profile} = quiz(1);
    const old = encodePalate(derivePalateRecord(quiz(2).profile));
    const {session, seen} = sim({prior:{...old, extension:'keep'}});
    await expect(publishPalateProfile(session, profile)).resolves.toHaveProperty('uri', uri);
    expect(seen[1].body).toMatchObject({swapRecord:cid, record:{extension:'keep'}});
  });
  it('reproduces a generic/failed profile read aborting map persistence but allows answers to save separately', async () => {
    const {profile, answers} = quiz();
    const {session, seen} = sim({readError:'InvalidRequest'});
    await expect(publishPalateProfile(session, profile)).rejects.toMatchObject({error:'InvalidRequest'});
    await expect(publishElicitation(session, answers)).resolves.toHaveProperty('uri',uri);
    expect(seen.map(x=>x.method)).toEqual(['com.atproto.repo.getRecord','com.atproto.repo.createRecord']);
  });
});

it('recognizes a lost answer acknowledgement at the same quiz key without replacing anything', async () => {
  const rkey = '3mg5aibcm2s2a';
  const { answers } = quiz();
  let stored: unknown;
  let writes = 0;
  let calls = 0;
  const session = { did, fetchHandler: async (url: string, init?: RequestInit) => {
    const address = new URL(url, 'https://fixture.invalid');
    if (address.pathname.endsWith('.getRecord')) {
      expect(address.searchParams.get('rkey')).toBe(rkey);
      return result({ uri, cid, value: stored });
    }
    calls++;
    const body = JSON.parse(await new Response(init!.body).text());
    expect(body.rkey).toBe(rkey);
    if (!stored) {
      stored = body.record;
      writes++;
      throw Error('simulated connection lost after commit');
    }
    return result({ error: 'InvalidSwap' }, 400);
  }} as unknown as OAuthSession;
  await expect(publishElicitation(session, answers, rkey)).resolves.toEqual({ uri, cid });
  await expect(publishElicitation(session, answers, rkey)).resolves.toEqual({ uri, cid });
  await expect(publishElicitation(session, { ...answers, responseModel: 'different' }, rkey)).rejects.toMatchObject({ error: 'InvalidSwap' });
  expect(calls).toBe(3);
  expect(writes).toBe(1);
});
