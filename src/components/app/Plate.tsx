import type { ComponentProps } from 'react';
import type { AskedQuestion } from '@/lib/palate/question-step';
import { cn } from '@/lib/utils';

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** Two glasses side by side, even on a phone: the choice is a comparison, so the plates should be read together rather than down a list. */
const isPair = ({ type, options }: AskedQuestion) => type === 'pair' && options.length === 2;

/** The box a question's plates are laid out in. */
export const platesClass = (question: AskedQuestion) =>
  cn('pb-3 pt-3 lg:pb-5 lg:pt-5', isPair(question) ? 'grid grid-cols-2 gap-2 lg:gap-3' : 'flex flex-col gap-2 lg:gap-3');

/** A question's words. Its heading is the page's own on `/questions`, and under a menu's name on a menu. */
export function QuestionHead({ question, as: Heading = 'h1' }: { question: AskedQuestion; as?: 'h1' | 'h2' }) {
  return (
    // On a phone the type is a size smaller and the plates tighter than from `lg`, so as much as can shows under the full-width map.
    <div className="flex flex-col gap-1.5 pt-3 lg:gap-3.5 lg:pt-6">
      <span className="label-caps">{question.label}</span>
      <Heading className="font-serif text-subtitle font-bold text-foreground lg:text-title">{question.text}</Heading>
      {question.subtitle && <p className="text-meta text-muted-foreground lg:text-ui">{question.subtitle}</p>}
    </div>
  );
}

/**
 * One answer. The whole plate is the target: a button where the answer is
 * taken in place, a link (`href`) on the front door, which has no script.
 */
export function Plate({
  question,
  index,
  picked = false,
  href,
  ...button
}: { question: AskedQuestion; index: number; picked?: boolean; href?: string } & Pick<ComponentProps<'button'>, 'onClick' | 'disabled'>) {
  const option = question.options[index];
  const pair = isPair(question);
  const className = cn(
    'flex border bg-card px-3 py-2.5 text-left transition-colors duration-150 lg:p-4.5',
    pair ? 'flex-col gap-1 lg:gap-2' : 'items-start gap-3 lg:gap-3.5',
    picked ? 'border-foreground shadow-mcm' : 'border-border hover:border-foreground'
  );
  const words = (
    <>
      <span className="w-4.5 shrink-0 pt-0.5 font-condensed text-ui font-semibold tracking-label text-muted-foreground">
        {ROMAN_NUMERALS[index] ?? index + 1}
      </span>
      <span className="flex flex-1 flex-col gap-0.5 lg:gap-1">
        <span
          className={cn(
            'font-serif text-prose font-bold text-foreground lg:text-plate',
            // Struck through when the question asks what to push away.
            picked && question.type === 'triad' && 'line-through decoration-primary'
          )}
        >
          {option.text}
        </span>
        {option.note && <span className="text-meta leading-snug text-muted-foreground">{option.note}</span>}
      </span>
    </>
  );
  return href ? (
    <a href={href} className={className}>{words}</a>
  ) : (
    <button type="button" aria-pressed={picked} className={className} {...button}>{words}</button>
  );
}
