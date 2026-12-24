import { compass } from '@/lib/copy';

/** The way to a menu: a member's opens the camera with it, and a guest, who can't scan, adds one. */
export function NewMenu({ isMember, onStart }: { isMember: boolean; onStart: (withScan: boolean) => void }) {
  return (
    <button type="button" onClick={() => onStart(isMember)} className="btn btn-primary w-full">
      {isMember ? compass.atMenu.scan : compass.atMenu.start}
    </button>
  );
}
