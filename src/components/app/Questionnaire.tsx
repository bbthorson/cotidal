import { useEffect, useCallback, useState } from 'react';
import type { AskedQuestion, QuestionStep } from '@/lib/palate/question-step';
import { a11y, quiz, tasteNotes } from '@/lib/copy';
import { CardLine } from './CardScreen';
import { Plate, platesClass, QuestionHead } from './Plate';
import { Notice } from './ui';

interface QuestionnaireProps {
  step: QuestionStep;
  isNavigating: boolean;
  /** The next question did not arrive: the plate stays chosen until it does. */
  stalled: boolean;
  onRetry: () => void;
  canGoBack: boolean;
  /** The question before this one, which a line of taste science may follow (`tasteNotes`). */
  justAnswered: string | null;
  onSelectOption: (index: number) => void;
  onBack: () => void;
  /** Out without finishing. */
  onSkip: () => void;
  /** Stop here and keep the answers, in place of skip, when they are enough. */
  onFinish: (() => void) | null;
}

/**
 * One question at a time, in the card over the map: where the answers point
 * so far is the ground on the map itself (`Questions.tsx`). The card's first
 * line is back, an honest count, skip. The whole plate is the
 * target; the chosen plate takes the letterpress offset — struck through when
 * the question asks what to push away — and the quiz advances on its own.
 */
export function Questionnaire({
  step: { question, number, atMost, progress, adding },
  isNavigating,
  stalled,
  onRetry,
  canGoBack,
  justAnswered,
  onSelectOption,
  onBack,
  onSkip,
  onFinish,
}: QuestionnaireProps) {
  if (!question) return null;
  const note = tasteNotes.find((n) => n.after === justAnswered);

  return (
    <div className="flex flex-col">
      <CardLine
        className="mt-1"
        back={{ label: quiz.back, describe: quiz.backLabel, onBack, disabled: !canGoBack || isNavigating }}
        aside={onFinish ? { label: quiz.done, describe: quiz.doneLabel, onSelect: onFinish } : { label: quiz.skip, describe: quiz.skipLabel, onSelect: onSkip }}
      >
        <span className="font-condensed text-ui font-bold tracking-label tabular-nums text-foreground">
          {number} <span className="font-normal text-muted-foreground">{adding ? quiz.countJoinerExact : quiz.countJoiner} {atMost}</span>
        </span>
      </CardLine>

      {/* One hairline; the terracotta bar is how far along you are */}
      <div
        className="relative mt-1.5 h-px bg-border"
        role="progressbar"
        aria-label={a11y.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div
          className="absolute -top-px left-0 h-0.75 bg-foreground transition-all duration-500 ease-out"
          style={{ width: `${Math.max(number / atMost, progress / 100) * 100}%` }}
        />
      </div>

      {/* Over the question, where a phone shows it: the plates fill the screen. */}
      {stalled && <Stalled onRetry={onRetry} />}

      {/* Keyed by question so the chosen plate resets between questions */}
      <QuestionStage
        key={question.id}
        question={question}
        isNavigating={isNavigating}
        canGoBack={canGoBack}
        onSelectOption={onSelectOption}
        onBack={onBack}
      />

      {note && (
        <aside aria-label={quiz.noteLabel} data-testid="taste-note" className="pb-4">
          <p className="label-caps">{quiz.noteLabel}</p>
          <p className="mt-1 text-ui leading-relaxed text-foreground">{note.text}</p>
        </aside>
      )}

      <p className="flex items-center gap-2 pb-2 text-meta text-muted-foreground">
        <span aria-hidden="true" className="inline-block h-3 w-5 rounded-full border border-dashed border-secondary" />
        {adding ? quiz.adding : quiz.narrowing}
      </p>
    </div>
  );
}

/** The next question did not arrive. */
export function Stalled({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 pt-3">
      <Notice tone="alert" className="w-full">{quiz.stalled}</Notice>
      <button type="button" onClick={onRetry} className="btn btn-outline px-4">{quiz.tryAgain}</button>
    </div>
  );
}

/** Keys 1–9 pick a plate and Backspace goes back, with no hint on screen: hints crowded every plate. */
export function usePlateKeys(count: number, pick: (index: number) => void, back: (() => void) | null) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= count) {
        e.preventDefault();
        pick(num - 1);
      } else if (e.key === 'Backspace' && back) {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, pick, back]);
}

interface QuestionStageProps {
  question: AskedQuestion;
  isNavigating: boolean;
  canGoBack: boolean;
  onSelectOption: (index: number) => void;
  onBack: () => void;
}

/** The question and its plates. Key it by the question, so the chosen plate resets between them. */
export function QuestionStage({ question, isNavigating, canGoBack, onSelectOption, onBack }: QuestionStageProps) {
  const [picked, setPicked] = useState<number | null>(null);

  const pick = useCallback(
    (index: number) => {
      if (isNavigating || picked !== null) return;
      setPicked(index);
      onSelectOption(index);
    },
    [isNavigating, picked, onSelectOption]
  );

  usePlateKeys(question.options.length, pick, canGoBack && !isNavigating ? onBack : null);

  return (
    <>
      <QuestionHead question={question} />
      <div className={platesClass(question)} role="group" aria-label={a11y.answerOptions}>
        {question.options.map((option, index) => (
          <Plate
            key={option.text}
            question={question}
            index={index}
            picked={picked === index}
            onClick={() => pick(index)}
            disabled={isNavigating && picked !== index}
          />
        ))}
      </div>
    </>
  );
}
