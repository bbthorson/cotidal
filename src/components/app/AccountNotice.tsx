import type { AccountReadIssue } from '@/lib/api-client';
import { accountRead } from '@/lib/copy';
import { signIn } from '@/lib/site-nav';

/**
 * One line when the account could not be read, and what to do about it: try
 * again, or sign in when the session is over, since trying again can't help.
 */
export function AccountNotice({ issue, onRetry }: { issue: AccountReadIssue; onRetry: () => void }) {
  const over = issue === 'signed-out';
  return (
    <div className="flex flex-wrap items-center gap-x-4 text-meta">
      <p role="status">{over ? accountRead.signedOut : accountRead.unavailable}</p>
      {over ? (
        <a href={signIn.href} className="link-inline inline-flex min-h-11 items-center">{accountRead.signIn}</a>
      ) : (
        <button type="button" className="link-inline min-h-11" onClick={onRetry}>{accountRead.retry}</button>
      )}
    </div>
  );
}
