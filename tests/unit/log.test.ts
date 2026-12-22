import { afterEach, expect, test, vi } from 'vitest';
import { logError } from '../../src/lib/log';

afterEach(() => vi.restoreAllMocks());

const logged = (err?: unknown) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  logError('Could not do it', err);
  return log.mock.lastCall![0];
};

test('an error is logged by its kind, its status and where it happened, all the way down', () => {
  const cause = Object.assign(new TypeError('inner'), { status: 502 });
  expect(logged(new Error('outer', { cause }))).toEqual({
    event: 'cotidal.error',
    what: 'Could not do it',
    error: { name: 'Error', at: expect.any(Array), cause: { name: 'TypeError', status: 502, at: expect.any(Array) } },
  });
  expect(logged(new Error('x')).error.at[0]).toContain('log.test.ts');
});

test('nothing an error quotes is kept: not its message, its cause’s, a second line, or a string', () => {
  const err = Object.assign(new Error('did:plc:secret\n    at @secret.example said secret', { cause: new Error('secret') }), { code: 'secret' });
  let key: unknown;
  try {
    JSON.parse('{"d":secret}');
  } catch (e) {
    key = e;
  }
  expect((key as Error).message).toContain('secret');
  for (const e of [err, key, 'secret', { secret: 1 }]) expect(JSON.stringify(logged(e))).not.toContain('secret');
  expect(logged()).toEqual({ event: 'cotidal.error', what: 'Could not do it' });
});
