import { useId, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import type { HandleSuggestion } from '@bbthorson/atproto-cf-auth/client';
import { overlays as copy } from '@/lib/copy';
import { ACCOUNT_MENU_ID } from '@/lib/site-nav';
import { MAX_COMPANIONS, type OverlaysState } from '@/hooks/useOverlays';
import { useHandleTypeahead } from '@/hooks/useHandleTypeahead';
import { HandleSuggestions, suggestionId } from './HandleSuggestions';
import { Sheet } from './Sheet';
import { Field, Icon, Notice } from './ui';

/**
 * Who the map is for, in the app bar beside the menu: a button, with a count
 * once anyone is on the map with you, and the sheet it opens, which lists them
 * and adds or removes one. The one way in (docs/design-system.md, Navigation),
 * out of the card because most people look alone.
 */
export function People({
  overlays,
  self,
}: {
  overlays: Pick<OverlaysState, 'companions' | 'addCompanion' | 'removeCompanion' | 'loading' | 'error' | 'clearError'>;
  /** Your own row, once you have a taste to rank by. */
  self: string | null;
}) {
  const { companions, loading, error } = overlays;
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState('');
  const typeahead = useHandleTypeahead(handle);
  const listboxId = useId();
  const errorId = useId();
  const listOpen = typeahead.suggestions.length > 0;

  const toggle = (next: boolean) => {
    // A tap here shuts the account menu; a key does not, and it would sit over the sheet.
    if (next) document.getElementById(ACCOUNT_MENU_ID)?.hidePopover?.();
    setOpen(next);
    setHandle('');
    typeahead.close();
    overlays.clearError();
  };

  const add = async (raw: string) => {
    if (raw.trim() && (await overlays.addCompanion(raw.trim()))) setHandle('');
  };

  const submit = (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    typeahead.close();
    void add(handle);
  };

  const choose = (suggestion: HandleSuggestion) => {
    setHandle(suggestion.handle);
    typeahead.close(suggestion.handle);
    void add(suggestion.handle);
  };

  const onKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (!listOpen) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      typeahead.moveActive(ev.key === 'ArrowDown' ? 1 : -1);
    } else if (ev.key === 'Enter' && typeahead.active) {
      ev.preventDefault();
      choose(typeahead.active);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => toggle(true)}
        aria-haspopup="dialog"
        aria-label={copy.peopleButton(companions.length)}
        data-testid="people-button"
        className="relative flex h-11 w-11 items-center justify-center text-foreground transition-colors hover:text-secondary"
      >
        <Icon>
          <circle cx="10" cy="8" r="4" />
          <path d="M3 20a7 7 0 0 1 14 0" />
          <path d="M20 8v6M17 11h6" />
        </Icon>
        {companions.length > 0 && (
          <span aria-hidden="true" data-testid="people-count" className="absolute right-0 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary font-condensed text-label font-bold text-card">
            {companions.length}
          </span>
        )}
      </button>

      <Sheet
        open={open}
        onOpenChange={toggle}
        title={copy.peopleTitle}
        line={copy.peopleLine}
        close={copy.peopleDone}
        onEscapeKeyDown={(ev) => {
          if (!listOpen) return;
          ev.preventDefault();
          typeahead.close();
        }}
        // With people listed the first control removes one, which is nothing to land on.
        startOnSheet={companions.length > 0}
      >
        <ul aria-live="polite" className="border-t border-foreground empty:hidden" data-testid="people-list">
          {self && <li className="flex min-h-11 items-center border-b border-border font-serif text-prose font-bold">{self}</li>}
          {companions.map((c) => (
            <li key={c.did} className="flex min-h-11 items-center justify-between gap-3 border-b border-border">
              <span className="min-w-0 truncate font-serif text-prose font-bold">@{c.handle}</span>
              <button
                type="button"
                onClick={() => overlays.removeCompanion(c.did)}
                aria-label={copy.remove(`@${c.handle}`)}
                className="btn-remove"
              >
                &times;
              </button>
            </li>
          ))}
        </ul>

        {companions.length >= MAX_COMPANIONS ? (
          <p className="text-meta text-muted-foreground">{copy.maxTable}</p>
        ) : (
          <div>
            <form onSubmit={submit} className="flex items-end gap-2">
              <div className="relative flex min-w-0 flex-1 flex-col gap-1.5">
                <Field label={copy.handleLabel} invalid={!!error}>
                  <input
                    type="text"
                    value={handle}
                    onChange={(ev) => {
                      setHandle(ev.target.value);
                      if (error) overlays.clearError();
                    }}
                    onKeyDown={onKeyDown}
                    onBlur={() => typeahead.close()}
                    placeholder={copy.handlePlaceholder}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode="url"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={listOpen}
                    aria-controls={listboxId}
                    aria-activedescendant={listOpen && typeahead.activeIndex >= 0 ? suggestionId(listboxId, typeahead.activeIndex) : undefined}
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                    className="field"
                  />
                </Field>
                {listOpen && (
                  <HandleSuggestions
                    id={listboxId}
                    label={copy.suggestionsLabel}
                    suggestions={typeahead.suggestions}
                    activeIndex={typeahead.activeIndex}
                    onActive={typeahead.setActive}
                    onChoose={choose}
                  />
                )}
              </div>
              <button type="submit" disabled={loading} className="btn btn-primary shrink-0 px-4">
                {loading ? copy.adding : copy.add}
              </button>
            </form>
            {error && (
              <Notice id={errorId} tone="alert" className="mt-2">
                {error}
              </Notice>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-meta text-muted-foreground">
              <span>{copy.trySample}</span>
              {[copy.sampleSurf, copy.sampleDeep].map((sample) => (
                <button key={sample} type="button" onClick={() => void add(sample)} className="link-inline inline-flex min-h-11 items-center">
                  {sample}
                </button>
              ))}
            </p>
          </div>
        )}
      </Sheet>
    </>
  );
}
