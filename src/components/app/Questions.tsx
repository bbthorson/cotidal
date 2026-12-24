import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAccountOnDevice } from '@/hooks/useAccountOnDevice';
import { useDiscoveryQuiz } from '@/hooks/useDiscoveryQuiz';
import { useQuestions } from '@/hooks/useQuestions';
import { START_OVER_PARAM } from '@/lib/atproto/paths';
import { accountRead, allAnswered, answered as answeredCopy, apiErrors, chart, compass, explore, known, reveal } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import { quadrantFor } from '@/lib/map/coordinates';
import { capMarks } from '@/lib/map/drawn';
import type { QuestionStep } from '@/lib/palate/question-step';
import { knownHref, mapHref, newMenuHref, questionsHref } from '@/lib/site-nav';
import { answersView, NAMED_MOVED } from '@/lib/views/moved-view';
import { CardFoot, CardLine, CardScreen } from './CardScreen';
import { MapScreen } from './MapScreen';
import { PalateMap } from './PalateMap';
import { Questionnaire, Stalled } from './Questionnaire';
import { QuizSaveNotice } from './QuizSaveNotice';
import { Reveal } from './Reveal';
import { Loading } from './ui';

type Props = {
  register: Register;
  signInEnabled: boolean;
  member: { did: string; handle: string | null } | null;
  /** What a first visit opens on (`nextStep([])`), so the server draws it. */
  firstQuestion: QuestionStep;
  startOver: boolean;
  /** The reader has a coordinate somewhere (`readerHasTaste`), which only the browser can read. */
  tasteExpected: boolean;
  bar?: ReactNode;
  barAccount?: ReactNode;
};

/**
 * The questions (`/questions`): a page of their own, on the map like every
 * other. While they run, the map draws the ground the answers make: on a first
 * visit a hill that tightens as they agree, on a later one your own taste,
 * changing. Then the reveal: where a first visit put you, or what more answers
 * did.
 */
export default function Questions(props: Props) {
  useAccountOnDevice(props.signInEnabled, props.member);
  return <QuestionsScreen {...props} />;
}

function QuestionsScreen({ register, member, firstQuestion, startOver, tasteExpected, bar, barAccount }: Props) {
  const q = useQuestions({ did: member?.did ?? null, startOver, expected: tasteExpected });
  const { landed } = q;
  const name = useCallback((n: string) => titleOf(register, n), [register]);
  const moved = useMemo(() => (landed?.kind === 'more' ? (landed.effect.rose.length > 0 ? landed.effect.rose : landed.effect.fell) : []), [landed]);
  const focus = useMemo(() => (moved.length > 0 ? new Set(capMarks(moved).map((d) => d.name)) : null), [moved]);
  const point = landed?.kind === 'first' ? landed.point : null;

  let content: ReactNode;
  if (landed?.kind === 'first') {
    const { to, bar: atBar } = q.came;
    content = (
      <Reveal
        x={landed.point.x}
        y={landed.point.y}
        main={
          to
            ? { label: atBar ? compass.atMenu.resume : reveal.continue, onSelect: () => q.leave(to) }
            : { label: compass.atMenu.start, onSelect: () => q.leave(newMenuHref) }
        }
        // On to filling in the map, unless they came for something: then that is next.
        onMap={to ? null : () => q.leave(knownHref)}
        onRetake={() => window.location.assign(retakeHref())}
        busy={q.leaving || q.quizSave.saving}
        note={landed.unsaved ? reveal.answersNotSaved : undefined}
      />
    );
  } else if (landed) {
    content = <MoreAnswered {...answersView(landed.effect, name)} busy={q.leaving} onMap={() => q.leave(mapHref)} onMore={() => q.leave(questionsHref)} />;
  } else if (q.state === 'trouble') {
    content = (
      <div className="pt-3 text-meta">
        <p role="status">{q.accountIssue === 'signed-out' ? accountRead.signedOut : apiErrors.accountUnavailable}</p>
        <button type="button" className="mt-1 min-h-11 underline" onClick={q.retryAccountRead}>{accountRead.retry}</button>
      </div>
    );
  } else if (q.state === 'reading') {
    content = <Loading />;
  } else {
    content = (
      <Asking
        // Which visit it is can be known only once the device is read: the questions start again for it.
        key={q.state}
        first={q.earlier.length > 0 ? null : firstQuestion}
        earlier={q.earlier}
        onAnswered={q.onAnswered}
        onLanded={q.onLanded}
        onAxes={q.setAxes}
        onSkip={() => q.leave(q.skipTo)}
      />
    );
  }

  return (
    <MapScreen
      bar={bar}
      barAccount={barAccount}
      label={explore.cardLabel}
      tone={landed ? 'reveal' : 'card'}
      rest="quiz"
      map={
        <PalateMap
          ground={q.ground}
          points={point ? [{ ...point, label: chart.youIn(quadrantFor(point.x, point.y).name), tone: 'yours' }] : undefined}
          focus={focus}
          named={moved.slice(0, NAMED_MOVED).map((d) => d.name)}
          name={name}
        />
      }
    >
      {member && <QuizSaveNotice save={q.quizSave} />}
      {content}
    </MapScreen>
  );
}

/** The same address, starting over: a coordinate that isn't them is replaced, not added to. */
function retakeHref(): string {
  const url = new URL(window.location.href);
  url.searchParams.set(START_OVER_PARAM, '1');
  return url.pathname + url.search;
}

/** The questions themselves, one at a time, or that there are none left. */
function Asking({
  first,
  earlier,
  onAnswered,
  onLanded,
  onAxes,
  onSkip,
}: Parameters<typeof useDiscoveryQuiz>[0] & {
  onAnswered: () => void;
  onAxes: (axes: QuestionStep['axes']) => void;
  onSkip: () => void;
}) {
  const quiz = useDiscoveryQuiz({ first, earlier, onLanded });
  const { step, answered } = quiz;
  const axes = step?.axes;
  useEffect(() => {
    if (axes) onAxes(axes);
  }, [axes, onAxes]);
  useEffect(() => {
    if (answered) onAnswered();
  }, [answered, onAnswered]);
  const [adding] = useState(earlier.length > 0);

  if (!step) return quiz.stalled ? <Stalled onRetry={quiz.retry} /> : <Loading />;
  if (!step.question && !answered) {
    return (
      <CardScreen
        back={{ label: explore.backToStart, onBack: onSkip }}
        title={allAnswered.title}
        line={allAnswered.body}
        action={<a href={knownHref} className="btn btn-primary w-full">{known.link}</a>}
      />
    );
  }
  return (
    <Questionnaire
      step={step}
      isNavigating={quiz.isNavigating}
      stalled={quiz.stalled}
      canGoBack={quiz.canGoBack}
      onSelectOption={quiz.handleAnswer}
      onRetry={quiz.retry}
      onBack={quiz.handleBack}
      onSkip={onSkip}
      onFinish={quiz.finish}
      adding={adding}
    />
  );
}

/** What a second visit's answers did, on the reveal's ground, as a rating's is told (`Moved`). */
function MoreAnswered({ title, body, busy, onMap, onMore }: { title: string; body: string; busy: boolean; onMap: () => void; onMore: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="flex grow flex-col">
      <CardLine className="mt-1" />
      <div className="flex flex-col gap-2.5 pb-6">
        <span className="label-caps text-reveal-muted">{answeredCopy.eyebrow}</span>
        <h1 ref={heading} tabIndex={-1} className="font-serif text-hero font-normal italic outline-hidden">{title}</h1>
        <p className="mt-1 font-serif text-prose">{body}</p>
        <button type="button" onClick={onMore} disabled={busy} className="link-caps flex min-h-11 items-center self-start text-reveal-foreground focus-ring-reveal">
          {answeredCopy.more} &rarr;
        </button>
      </div>
      <CardFoot tone="reveal">
        <button type="button" onClick={onMap} disabled={busy} className="btn btn-reveal w-full">{answeredCopy.onward}</button>
      </CardFoot>
    </div>
  );
}
