import { useEffect, useRef } from 'react';
import type { Explore } from '@/hooks/useExplore';
import { answered, compass, quiz } from '@/lib/copy';
import { newMenuHref, questionsHref } from '@/lib/site-nav';
import type { BarView } from '@/lib/views/bar-view';
import { CardLine } from './CardScreen';
import { QuestionStage, Stalled } from './Questionnaire';

/** One of the two questions (`useFirstGuess`), in the map's place: no drink and no region shows until both are answered. */
export function GuessQuestion({ guess }: { guess: Explore['guess'] }) {
  const { step } = guess;
  const section = useRef<HTMLElement>(null);
  const id = step?.question?.id;
  useEffect(() => {
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (!id) return;
    // The button that asked, or the plate that answered, is gone: go on from the question.
    section.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: 'nearest', behavior });
  }, [id]);
  if (!step?.question) return null;
  return (
    <section ref={section} tabIndex={-1} aria-label={step.question.text} data-testid="guess-question" className="map-question flex scroll-mt-16 flex-col p-4 outline-hidden">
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
        onMap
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
