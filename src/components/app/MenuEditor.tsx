import type { Dispatch, SetStateAction } from 'react';
import { compass } from '@/lib/copy';
import type { MenuItem } from '@/lib/drinks/menu-rank';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import { appendBarLine, appendBarLines } from '@/lib/views/bar-view';
import { useMenuCapture } from '@/hooks/useMenuCapture';
import { MenuEntry } from './MenuEntry';
import { PostPhoto } from './PostPhoto';

/**
 * Putting a menu in: the bar's name when it has none of its own, lines typed,
 * pasted or photographed, and posting the photo. Kept apart from reading one
 * (`MenuView`), so choosing a drink never happens among form fields.
 */
export function MenuEditor({
  venue,
  bar,
  register,
  items,
  setItems,
  typedBar,
  setTypedBar,
  isMember,
  signInEnabled,
  onSignIn,
}: {
  venue: Venue;
  bar: string | null;
  register: Register;
  items: MenuItem[];
  setItems: Dispatch<SetStateAction<MenuItem[]>>;
  /** A menu with no bar to start from can still say which bar it is. */
  typedBar: string;
  setTypedBar: (name: string) => void;
  isMember: boolean;
  signInEnabled: boolean;
  onSignIn?: () => void;
}) {
  const capture = useMenuCapture(isMember, register, setItems);
  return (
    <div className="mt-4" data-testid="menu-editor">
      {venue.name === null && (
        <label className="mb-4 flex flex-col gap-1.5">
          <span className="label-caps">{compass.atMenu.barLabel}</span>
          <input value={typedBar} onChange={(e) => setTypedBar(e.target.value)} maxLength={200} autoComplete="off" className="field min-h-11" />
        </label>
      )}
      <MenuEntry
        register={register}
        capture={capture}
        signInEnabled={signInEnabled}
        onSignIn={onSignIn}
        onAddLine={(line) => setItems((prev) => appendBarLine(prev, line, register))}
        onAddLines={(text) => setItems((prev) => appendBarLines(prev, text, register))}
      />
      {capture.photo && <PostPhoto key={capture.photo.base64} photo={capture.photo} venue={venue} bar={bar} items={items} />}
    </div>
  );
}
