import { asking } from '@/lib/copy';
import type { Explore } from '@/hooks/useExplore';
import { signIn } from '@/lib/site-nav';
import { askLine, unknownLines } from '@/lib/views/ask-view';

/**
 * In the search's results, the way to ask for what was typed in your own
 * words. It is a tap, never sent as you type; for a member, and a way to sign
 * in for a guest. `first` when nothing else was found, so Enter asks.
 */
export function AskRow({ e, first, signInEnabled }: { e: Pick<Explore, 'query' | 'ask' | 'asking' | 'asked' | 'isMember'>; first: boolean; signInEnabled: boolean }) {
  const words = e.query.trim();
  if (e.asked && !e.asked.failed) return null;
  if (!e.isMember) {
    return signInEnabled ? (
      <div className="border-b border-border px-3.5 py-2" data-testid="ask-sign-in">
        <a href={signIn.href} className="link-go flex">
          {asking.signIn} &rarr;
        </a>
        <p className="text-meta text-muted-foreground">{asking.signInNote}</p>
      </div>
    ) : null;
  }
  return (
    <div className="border-b border-border px-3.5 py-2">
      {e.asking ? (
        <p role="status" className="text-meta text-muted-foreground">
          {asking.waiting}
        </p>
      ) : (
        <>
          <button type="button" onClick={e.ask} data-testid="ask" {...(first ? { 'data-result': true } : {})} className="link-go flex text-left">
            {asking.action(words)} &rarr;
          </button>
          <p role={e.asked?.failed ? 'alert' : undefined} className="text-meta text-muted-foreground">
            {e.asked?.failed ? asking.failed : asking.note}
          </p>
        </>
      )}
    </div>
  );
}

/** Over what an ask found: how it was read, and what of it we cannot say. */
export function AskedLine({ e, found }: { e: Pick<Explore, 'asked' | 'name'>; found: boolean }) {
  if (!e.asked || e.asked.failed) return null;
  const { ask } = e.asked;
  const unknown = ask ? unknownLines(ask) : [];
  const line = ask && askLine(ask, e.name);
  return (
    <div role="status" data-testid="asked" className="border-b border-border px-3.5 py-2 text-meta text-muted-foreground">
      {!ask && <p>{asking.nothingRead}</p>}
      {line && unknown.length === 0 && <p>{asking.readAs(line)}</p>}
      {unknown.map((u) => (
        <p key={u}>{u}</p>
      ))}
      {ask && !found && unknown.length === 0 && <p>{asking.noneFit}</p>}
    </div>
  );
}
