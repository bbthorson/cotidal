import { useRef, useState } from 'react';
import { askFor } from '@/lib/api-client';
import { MAX_ASK, type Ask } from '@/lib/drinks/ask';

/**
 * What the words in the search ask for, once a member taps to ask
 * (`/api/ask`). Nothing is sent as they type. An answer stands while its
 * words are in the box, and one that comes back after they changed is dropped.
 */
export function useAsk(query: string) {
  const question = query.trim();
  const [answer, setAnswer] = useState<{ question: string; ask: Ask | null; failed: boolean } | null>(null);
  const [waitingOn, setWaitingOn] = useState<string | null>(null);
  const latest = useRef<string | null>(null);

  const ask = () => {
    if (!question || question.length > MAX_ASK || waitingOn === question) return;
    latest.current = question;
    setWaitingOn(question);
    void askFor(question).then((read) => {
      if (latest.current !== question) return;
      setWaitingOn(null);
      setAnswer({ question, ask: read?.ask ?? null, failed: !read });
    });
  };

  return {
    ask,
    asking: waitingOn !== null && waitingOn === question,
    /** What these words were read as: null until asked. */
    asked: answer?.question === question ? answer : null,
  };
}
