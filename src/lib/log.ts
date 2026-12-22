/**
 * The one way the server logs an error. Production keeps its logs for a week
 * (`[observability]` in `wrangler.toml`), and an error's message can quote
 * what it was handling: a handle, a DID, a record, part of a key. So what is
 * kept is where it happened and what kind it was, never the message.
 */

/** Errors inside errors, as far down as is worth reading. */
const DEEPEST = 3;

interface Described {
  name: string;
  status?: number;
  code?: number;
  /** The calls that led to it, without the message a stack starts with. */
  at?: string[];
  cause?: Described;
}

function describe(err: unknown, depth = 0): Described {
  if (!(err instanceof Error)) return { name: typeof err };
  const { status, code } = err as { status?: unknown; code?: unknown };
  const at = (err.stack ?? '').split('\n').filter((line) => /^\s+at .*:\d+:\d+\)?$/.test(line)).slice(0, 5).map((line) => line.trim());
  return {
    name: err.constructor.name,
    // Numbers only: a string code is the sender's own words.
    ...(typeof status === 'number' ? { status } : {}),
    ...(typeof code === 'number' ? { code } : {}),
    ...(at.length > 0 ? { at } : {}),
    ...(err.cause !== undefined && depth < DEEPEST ? { cause: describe(err.cause, depth + 1) } : {}),
  };
}

/** `what` is a fixed phrase for what failed: never build it from a request. */
export function logError(what: string, err?: unknown): void {
  console.error({ event: 'cotidal.error', what, ...(err === undefined ? {} : { error: describe(err) }) });
}
