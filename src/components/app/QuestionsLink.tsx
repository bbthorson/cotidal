import type { ReactNode } from 'react';
import { questionsFrom, questionsHref } from '@/lib/site-nav';

/** The way to the questions from the map: they finish back on what its address is about, read as it is tapped. */
export function QuestionsLink({ className, children, testId }: { className: string; children: ReactNode; testId?: string }) {
  return (
    <a
      href={questionsHref}
      onClick={(ev) => {
        ev.currentTarget.href = questionsFrom(new URLSearchParams(window.location.search));
      }}
      data-testid={testId}
      className={className}
    >
      {children}
    </a>
  );
}
