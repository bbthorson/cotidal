import { coldState, compass } from '@/lib/copy';
import { questionsHref } from '@/lib/site-nav';
import { ScreenHeader } from './ui';

/**
 * What a page that needs a coordinate says to someone with none: what the
 * page is for, and one thing to do — answer the questions. The other two ways
 * in, signing in to bring one from an account or trying a pour as a guest,
 * are a quiet line under it, so the card asks one thing (docs/design-system.md,
 * rule 10).
 */
export function ColdState({
  eyebrow,
  body = coldState.body,
  onQuiz,
  onMenu,
  onSignIn,
  onGuest,
}: {
  /** What the sheet is, where no tab already says it (the rating sheet). */
  eyebrow?: string;
  /** Why a coordinate comes first, where something is waiting on it (a chat's list of drinks). */
  body?: string;
  /** Open the questions in place, on the map (`?quiz=1` is the same, as a link). */
  onQuiz?: () => void;
  onMenu?: () => void;
  onSignIn: () => void;
  onGuest: () => void;
}) {
  const quiet =
    'link-caps px-1 text-secondary hover:underline hover:underline-offset-4';
  return (
    <div className="pb-10 pt-4">
      <ScreenHeader eyebrow={eyebrow} title={coldState.title} lede={body} />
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
      {onMenu && (
        <button type="button" onClick={onMenu} className="btn btn-outline mt-3 w-full">
          {compass.atMenu.homeTitle}
        </button>
      )}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 text-muted-foreground">
        <button type="button" onClick={onSignIn} className={quiet}>
          {coldState.signInCta}
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={onGuest} className={quiet}>
          {coldState.guestCta}
        </button>
      </p>
      <p className="text-center text-meta text-muted-foreground">{coldState.guestNote}</p>
    </div>
  );
}
