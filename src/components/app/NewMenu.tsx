import { compass } from '@/lib/copy';

/** The way to a menu: a member's opens the camera with it, and a guest, who can't scan, adds one. */
export function NewMenu({ isMember, onStart, quiet = false }: { isMember: boolean; onStart: (withScan: boolean) => void; /** A link, where the main button is something else. */ quiet?: boolean }) {
  return (
    <button type="button" onClick={() => onStart(isMember)} className={quiet ? 'link-go flex' : 'btn btn-primary w-full'}>
      {isMember ? compass.atMenu.scan : compass.atMenu.start}
      {quiet && <> &rarr;</>}
    </button>
  );
}
