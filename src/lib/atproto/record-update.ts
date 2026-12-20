import type { Agent } from '@atproto/api';

/** Keep forward-compatible top-level fields without resurrecting cleared known fields. */
export function preserveRecordFields<T extends object>(
  previous: unknown,
  next: T,
  known: readonly string[],
): T {
  if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return next;
  const omit = new Set(['$type', '__proto__', 'constructor', 'prototype', ...known]);
  const extensions = Object.fromEntries(Object.entries(previous).filter(([key]) => !omit.has(key)));
  return { ...extensions, ...next };
}

/** An unavailable read is not evidence that a record is absent. */
export async function readRecordForUpdate(agent: Agent, repo: string, collection: string, rkey: string) {
  try {
    return (await agent.com.atproto.repo.getRecord({ repo, collection, rkey })).data;
  } catch (error) {
    const name = (error as { error?: unknown } | null)?.error;
    if (name === 'RecordNotFound') return null;
    throw error;
  }
}
