import { coldState, compass } from '@/lib/copy';
import { questionsHref } from '@/lib/site-nav';
import { CardScreen, type WayOut } from './CardScreen';

/**
 * What a screen that needs a coordinate says to someone with none: what it is
 * for, and one thing to do, answer the questions. Signing in to bring one from
 * an account is the first line's; a menu and a pour as a guest are quiet links
 * (docs/design-system.md, The card's places).
 */
export function ColdState({
  back,
  body = coldState.body,
  onQuiz,
  onMenu,
  onSignIn,
  onGuest,
}: {
  back?: WayOut;
  /** Why a coordinate comes first, where something is waiting on it (a chat's list of drinks). */
  body?: string;
  /** Open the questions in place, on the map (`?quiz=1` is the same, as a link). */
  onQuiz?: () => void;
  onMenu?: () => void;
  onSignIn: () => void;
  onGuest: () => void;
}) {
  const quiet = 'link-caps flex min-h-11 items-center text-secondary hover:underline hover:underline-offset-4';
  return (
    <CardScreen
      back={back}
      aside={{ label: coldState.signInCta, onSelect: onSignIn }}
      title={coldState.title}
      line={body}
      action={
        <a
          href={questionsHref}
          onClick={(ev) => {
            if (!onQuiz) return;
            ev.preventDefault();
            onQuiz();
          }}
          className="btn btn-primary w-full"
        >
          {coldState.quizCta}
        </a>
      }
    >
      {onMenu && (
        <button type="button" onClick={onMenu} className={quiet}>
          {compass.atMenu.homeTitle} &rarr;
        </button>
      )}
      <button type="button" onClick={onGuest} className={quiet}>
        {coldState.guestCta} &rarr;
      </button>
      <p className="text-meta text-muted-foreground">{coldState.guestNote}</p>
    </CardScreen>
  );
}
