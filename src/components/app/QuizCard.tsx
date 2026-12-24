import { useCallback, useEffect, useState } from 'react';
import type { AxisBelief } from '@/lib/palate/belief-state';
import { useDiscoveryQuiz } from '@/hooks/useDiscoveryQuiz';
import type { QuestionStep } from '@/lib/palate/question-step';
import type { ElicitationRecord } from '@/lib/atproto/elicitation-record';
import { reveal } from '@/lib/copy';
import type { UserProfile } from '@/lib/palate/profile';
import { Questionnaire } from './Questionnaire';
import { Reveal } from './Reveal';

/**
 * The questions and the reveal, as a state of the map's card (`/?quiz=1`,
 * `Explore.tsx`), never a page of their own: two beats over the map. While
 * the questions run, the map draws the ground the answers so far make, which
 * tightens as they agree (`onBelief`); when they finish, the point settles there (`onPoint`)
 * and the card turns to the reveal on its ink ground. Continue hands the
 * new coordinate to the map (`onDone`), which is already on the drink the
 * reader came from, if any.
 *
 * The coordinate on a member's account is replaced when the new one is
 * published (`useDiscoveryQuiz`), not before: leaving partway changes
 * nothing there.
 */
export function QuizCard({
  firstQuestion,
  onBelief,
  onPoint,
  onDone,
  resumeMenu,
  onSkip,
  onAnswered,
  saveAccountQuiz,
  saving,
}: {
  firstQuestion: QuestionStep;
  onBelief: (axes: Record<'x' | 'y', AxisBelief> | null) => void;
  /** Once the first question is answered: from then a coordinate arriving from elsewhere no longer answers them. */
  onAnswered: () => void;
  onPoint: (point: { x: number; y: number } | null) => void;
  onDone: (profile: UserProfile, pickFromMenu: boolean) => void;
  resumeMenu: boolean;
  onSkip: () => void;
  saveAccountQuiz?: (profile: UserProfile, answers: ElicitationRecord) => void;
  saving?: boolean;
}) {
  const [finished, setFinished] = useState<UserProfile | null>(null);
  const [invalid, setInvalid] = useState(false);
  const handleComplete = useCallback((p: UserProfile, answers: ElicitationRecord | null) => {
    setFinished(p);
    if (saveAccountQuiz && answers) saveAccountQuiz(p, answers);
    setInvalid(!!saveAccountQuiz && !answers);
  }, [saveAccountQuiz]);
  const quiz = useDiscoveryQuiz(firstQuestion, handleComplete, !!saveAccountQuiz);
  const axes = quiz.step.axes;

  useEffect(() => {
    onBelief(axes);
  }, [axes, onBelief]);
  useEffect(() => {
    if (quiz.answered) onAnswered();
  }, [quiz.answered, onAnswered]);

  const clamp = (v: number) => Math.max(-10, Math.min(10, v));
  const point = finished ? { x: clamp(finished.x), y: clamp(finished.y) } : null;
  useEffect(() => {
    onPoint(point);
    // `point` is derived from `finished`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, onPoint]);

  if (finished && point) {
    return (
      <Reveal
        x={point.x}
        y={point.y}
        onContinue={() => onDone(finished, false)}
        onMenu={() => onDone(finished, true)}
        resumeMenu={resumeMenu}
        saving={saving}
        note={invalid ? reveal.answersNotSaved : undefined}
        onRetake={() => {
          setFinished(null);
          quiz.resetQuiz();
        }}
      />
    );
  }
  return (
    <Questionnaire
      step={quiz.step}
      isNavigating={quiz.isNavigating}
      stalled={quiz.stalled}
      canGoBack={quiz.canGoBack}
      onSelectOption={quiz.handleAnswer}
      onRetry={quiz.retry}
      onBack={quiz.handleBack}
      onExploreAsGuest={onSkip}
    />
  );
}
