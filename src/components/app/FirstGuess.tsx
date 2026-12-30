import { useEffect, useRef } from 'react';
import type { Explore } from '@/hooks/useExplore';
import { answered, compass, quiz } from '@/lib/copy';
import { newMenuHref, questionsHref } from '@/lib/site-nav';
import type { BarView } from '@/lib/views/bar-view';
import { CardLine } from './CardScreen';
import { QuestionStage, Stalled } from './Questionnaire';

/** One of the two questions, over the menu it ranks (`useFirstGuess`). */
export function GuessQuestion({ guess }: { guess: Explore['guess'] }) {
  const { step } = guess;
  const section = useRef<HTMLElement>(null);
  const id = step?.question?.id;
  // Under a phone's full-width map its plates are out of sight: the card comes up as far as they need.
  useEffect(() => {
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (id) section.current?.scrollIntoView({ block: 'nearest', behavior });
  }, [id]);
  if (!step?.question) return null;
  return (
    <section ref={section} data-testid="guess-question" className="mb-4 scroll-mt-16 border-b border-foreground pt-3">
      <CardLine
        back={{ label: quiz.back, describe: quiz.backLabel, onBack: () => guess.back?.(), disabled: !guess.back }}
        aside={{ label: compass.atMenu.guess.close, describe: compass.atMenu.guess.closeLabel, onSelect: guess.close }}
      >
        <span className="font-condensed text-ui font-bold tracking-label tabular-nums text-foreground">
          {step.number} <span className="font-normal text-muted-foreground">{quiz.countJoinerExact} {step.atMost}</span>
        </span>
      </CardLine>
      {guess.stalled && <Stalled onRetry={guess.retry} />}
      <QuestionStage
        key={step.question.id}
        question={step.question}
        as="h2"
        isNavigating={guess.isNavigating}
        canGoBack={!!guess.back}
        onSelectOption={guess.answer}
        onBack={() => guess.back?.()}
      />
    </section>
  );
}

/**
 * What two answers make of a menu, said to be the guess it is, and the ways on
 * from it. A made-up bar's menu leads to a real one instead of a pick.
 */
export function FirstGuess({ guess, sample, landed }: { guess: NonNullable<BarView['guess']>; sample: boolean; /** They were just answered, so this is what to read next. */ landed: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (landed) heading.current?.focus();
  }, [landed]);
  const copy = compass.atMenu.guess;
  return (
    <section data-testid="first-guess" className="mb-2 border-b border-foreground py-3">
      <p className="label-caps">{copy.eyebrow}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-1 font-serif text-subtitle font-bold text-foreground outline-hidden">
        {sample ? copy.sampleTitle(guess.title) : guess.title}
      </h2>
      {guess.has && <p className="mt-1 text-meta text-muted-foreground">{copy.has(guess.has)}</p>}
      {sample && <p className="mt-1 text-meta text-muted-foreground">{copy.sampleSurprise}</p>}
      {sample ? (
        <a href={newMenuHref} className="link-go flex">{copy.realMenu} &rarr;</a>
      ) : (
        <a href={questionsHref} className="link-go flex">{answered.more} &rarr;</a>
      )}
    </section>
  );
}
