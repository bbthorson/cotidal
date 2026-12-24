import { useEffect, useRef, useState } from 'react';
import { explore, publicMap, reset as copy } from '@/lib/copy';
import type { UserProfile } from '@/lib/palate/profile';
import type { ResetIntent } from '@/lib/palate/reset';
import { CardScreen } from './CardScreen';
import { QuestionsLink } from './QuestionsLink';
import { ResetTaste } from './ResetTaste';
import { Notice } from './ui';

/** Changing or clearing a guest's taste, in the card (`?pours=reset`), over Your pours. A member's is `/reset`. */
export function GuestReset({
  onClose,
  profile,
  pours,
  remembered,
  onReset,
}: {
  onClose: () => void;
  profile: UserProfile | null;
  pours: number;
  remembered: number;
  /** Does it on the device; answers whether the coordinate went where it should. */
  onReset: (intent: ResetIntent, form: FormData) => boolean;
}) {
  const [done, setDone] = useState<{ text: string; times: number } | null>(null);
  const notice = useRef<HTMLDivElement>(null);
  // The row that was open is shut or gone: go to what says so, which is at the top.
  useEffect(() => {
    if (done) notice.current?.focus();
  }, [done]);
  return (
    <CardScreen
      back={{ label: explore.yoursTitle, onBack: onClose }}
      title={copy.title}
      line={copy.lede}
      action={
        profile ? undefined : (
          <QuestionsLink className="btn btn-primary w-full">
            {publicMap.guestCta}
          </QuestionsLink>
        )
      }
    >
      {done && (
        <div ref={notice} tabIndex={-1} className="scroll-my-16 focus:outline-hidden">
          <Notice tone="status" className="mb-4">
            {done.text}
          </Notice>
        </div>
      )}
      <ResetTaste
        key={done?.times ?? 0}
        aversions={profile && { smoke: profile.dislikesSmoke, bitter: profile.dislikesBitter, anise: profile.dislikesAnise }}
        pours={pours}
        remembered={remembered}
        how={{
          from: 'device',
          onReset: (intent, form) => {
            const moved = onReset(intent, form);
            const text = intent === 'pours' && !moved ? copy.pours.stayed : copy[intent].done;
            setDone((last) => ({ text, times: (last?.times ?? 0) + 1 }));
          },
        }}
      />
    </CardScreen>
  );
}
