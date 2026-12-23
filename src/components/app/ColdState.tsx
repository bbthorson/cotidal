import { coldState, compass } from '@/lib/copy';
import { questionsHref } from '@/lib/site-nav';
import { CardScreen, type WayOut } from './CardScreen';

/**
 * What a screen that needs a coordinate says to someone with none: what it is
 * for, and one thing to do, answer the questions. Signing in to bring one from
 * an account is the first line's, for a guest; a menu and rating a drink are quiet links
 * (docs/design-system.md, The card's places).
 */
export function ColdState({
  back,
  body = coldState.body,
  onQuiz,
  onMenu,
  onSignIn,
  onRate,
  isMember,
}: {
  back?: WayOut;
  /** Why a coordinate comes first, where something is waiting on it (a chat's list of drinks). */
  body?: string;
  /** Open the questions in place, on the map (`?quiz=1` is the same, as a link). */
  onQuiz?: () => void;
  onMenu?: () => void;
  onSignIn: () => void;
  /** Rate a drink with no coordinate yet: a guest's stays on the device, a member's is saved. */
  onRate: () => void;
  isMember: boolean;
}) {
  return (
    <CardScreen
      back={back}
      aside={isMember ? undefined : { label: coldState.signInCta, onSelect: onSignIn }}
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
        <button type="button" onClick={onMenu} className="link-go flex">
          {compass.atMenu.homeTitle} &rarr;
        </button>
      )}
      <button type="button" onClick={onRate} className="link-go flex">
        {isMember ? coldState.memberCta : coldState.guestCta} &rarr;
      </button>
      {!isMember && <p className="text-meta text-muted-foreground">{coldState.guestNote}</p>}
    </CardScreen>
  );
}
