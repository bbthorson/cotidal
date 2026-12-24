import type { useAccountQuizSave } from '@/hooks/useAccountQuizSave';
import { reveal } from '@/lib/copy';

/** Whether a member's answers have reached their account, and trying again when they haven't. */
export function QuizSaveNotice({ save }: { save: ReturnType<typeof useAccountQuizSave> }) {
  if (!save.saving && !save.saved && !save.pending) return null;
  return (
    <div className="pt-3 text-meta">
      <p role="status">{save.saving ? reveal.saving : save.saved ? reveal.saved : save.kept ? reveal.queued : reveal.notKept}</p>
      {save.pending && !save.saving && (
        <button type="button" className="mt-1 min-h-11 underline" onClick={save.retry}>{reveal.retry}</button>
      )}
    </div>
  );
}
