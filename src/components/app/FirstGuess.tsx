import { useEffect, useRef } from 'react';
import type { Explore } from '@/hooks/useExplore';
import { a11y, answered, compass, quiz } from '@/lib/copy';
import { newMenuHref, questionsHref, tasteScienceHref } from '@/lib/site-nav';
import type { BarView } from '@/lib/views/bar-view';
import { CardLine } from './CardScreen';
import { QuarterPlate } from './Plate';
import { Stalled, usePlateKeys } from './Questionnaire';

/** How many answers cover the map, a quarter each; "None of these" is no place on it, and goes under the question. */
const QUARTERS = 4;

/**
 * The answers to one of the two questions (`useFirstGuess`), over the map, a
 * quarter each: no drink and no region shows until both are answered. What is
 * asked is in the card (`GuessQuestion`).
 */
export function GuessPlates({ guess }: { guess: Explore['guess'] }) {
  const question = guess.step?.question;
  usePlateKeys(question?.options.length ?? 0, guess.answer, guess.back);
  const plates = useRef<HTMLDivElement>(null);
  const id = question?.id;
  // The button that asked was at the foot of a menu, which may have been scrolled up over the map.
  useEffect(() => {
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (id) plates.current?.scrollIntoView({ block: 'nearest', behavior });
  }, [id]);
  if (!question) return null;
  return (
    <div ref={plates} role="group" aria-label={a11y.answerOptions} data-testid="guess-plates" className="map-question grid scroll-mt-16 grid-cols-2 grid-rows-2 gap-px border-border bg-border lg:border">
      {question.options.slice(0, QUARTERS).map((option, index) => (
        <QuarterPlate
          key={option.text}
          question={question}
          index={index}
          picked={guess.picked === index}
          onClick={() => guess.answer(index)}
          disabled={guess.isNavigating && guess.picked !== index}
        />
      ))}
    </div>
  );
}

/** What the plates over the map answer, in the card. */
export function GuessQuestion({ guess }: { guess: Explore['guess'] }) {
  const { step } = guess;
  const heading = useRef<HTMLHeadingElement>(null);
  const id = step?.question?.id;
  // The button that asked, or the plate that answered, is gone: go on from the question.
  useEffect(() => {
    if (id) heading.current?.focus({ preventScroll: true });
  }, [id]);
  if (!step?.question) return null;
  const { question } = step;
  return (
    <section data-testid="guess-question" className="pt-3">
      <CardLine
        back={{ label: quiz.back, describe: quiz.backLabel, onBack: () => guess.back?.(), disabled: !guess.back }}
        aside={{ label: compass.atMenu.guess.close, describe: compass.atMenu.guess.closeLabel, onSelect: guess.close }}
      >
        <span className="font-condensed text-ui font-bold tracking-label tabular-nums text-foreground">
          {step.number} <span className="font-normal text-muted-foreground">{quiz.countJoinerExact} {step.atMost}</span>
        </span>
      </CardLine>
      <h2 ref={heading} tabIndex={-1} className="pt-2 font-serif text-subtitle font-bold text-foreground outline-hidden">{question.text}</h2>
      {question.options.slice(QUARTERS).map((option, i) => (
        <button
          key={option.text}
          type="button"
          aria-pressed={guess.picked === QUARTERS + i}
          disabled={guess.isNavigating}
          onClick={() => guess.answer(QUARTERS + i)}
          className="btn btn-outline mt-3 w-full"
        >
          {option.text}
        </button>
      ))}
      {guess.stalled && <Stalled onRetry={guess.retry} />}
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
    <section data-testid="first-guess" className="pb-2 pt-3">
      <p className="label-caps">{copy.eyebrow}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-1 font-serif text-subtitle font-bold text-foreground outline-hidden">
        {sample ? copy.sampleTitle(guess.title) : guess.title}
      </h2>
      {guess.has && <p className="mt-1 text-meta text-muted-foreground">{copy.has(guess.has)}</p>}
      {sample && <p className="mt-1 text-meta text-muted-foreground">{copy.sampleSurprise}</p>}
      {sample ? (
        <div className="flex flex-wrap gap-x-6">
          <a href={newMenuHref} className="link-go flex">{copy.realMenu} &rarr;</a>
          <a href={tasteScienceHref} className="link-go flex">{copy.whyHard} &rarr;</a>
        </div>
      ) : (
        <a href={questionsHref} className="link-go flex">{answered.more} &rarr;</a>
      )}
    </section>
  );
}
