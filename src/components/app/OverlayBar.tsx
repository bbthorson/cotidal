import { useId, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import type { HandleSuggestion } from '@bbthorson/atproto-cf-auth/client';
import { compass, explore, overlays as copy } from '@/lib/copy';
import type { Explore } from '@/hooks/useExplore';
import type { OverlaysState } from '@/hooks/useOverlays';
import { cn } from '@/lib/utils';
import { useHandleTypeahead } from '@/hooks/useHandleTypeahead';
import { HandleSuggestions, suggestionId } from './HandleSuggestions';
import { DrinkRow } from './DrinkRow';
import { NearList } from './Near';
import { Notice, SectionTitle } from './ui';

type CompanionControls = Pick<OverlaysState, 'companions' | 'addCompanion' | 'loading' | 'error' | 'clearError'>;

/** Inline `@handle` form for adding a friend or table member, suggesting accounts as a handle is typed. */
function CompanionForm({
  overlays,
  onClose,
}: {
  overlays: CompanionControls;
  onClose: () => void;
}) {
  const [handle, setHandle] = useState('');
  const typeahead = useHandleTypeahead(handle);
  const listboxId = useId();
  const listOpen = typeahead.suggestions.length > 0;

  const add = async (raw: string) => {
    if (!raw.trim()) return;
    const ok = await overlays.addCompanion(raw.trim());
    if (ok) {
      setHandle('');
      onClose();
    }
  };

  const submit = async (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    typeahead.close();
    await add(handle);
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
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      typeahead.close();
    }
  };

  const quickAdd = async (sample: string) => {
    const ok = await overlays.addCompanion(sample);
    if (ok) onClose();
  };

  return (
    <div className="border-y border-border py-2.5">
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={handle}
            onChange={(ev) => {
              setHandle(ev.target.value);
              if (overlays.error) overlays.clearError();
            }}
            onKeyDown={onKeyDown}
            onBlur={() => typeahead.close()}
            placeholder={copy.handlePlaceholder}
            aria-label={copy.handleLabel}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={listOpen}
            aria-controls={listboxId}
            aria-activedescendant={listOpen && typeahead.activeIndex >= 0 ? suggestionId(listboxId, typeahead.activeIndex) : undefined}
            className="field min-h-10 w-full"
            data-testid="overlay-handle-input"
          />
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
        <button type="submit" disabled={overlays.loading} className="btn btn-outline shrink-0 px-3">
          {overlays.loading ? copy.adding : copy.add}
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            overlays.clearError();
          }}
          className="link-caps shrink-0 px-1 text-muted-foreground hover:text-foreground"
        >
          {copy.cancel}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
        <span>{copy.trySample}</span>
        <button type="button" onClick={() => void quickAdd(copy.sampleSurf)} className="link-inline">
          {copy.sampleSurf}
        </button>
        <button type="button" onClick={() => void quickAdd(copy.sampleDeep)} className="link-inline">
          {copy.sampleDeep}
        </button>
      </div>
      {overlays.error && (
        <Notice tone="alert" className="mt-2">
          {overlays.error}
        </Notice>
      )}
    </div>
  );
}

/**
 * Quiet secondary trigger at the bottom of the drawer for the occasional
 * group/table decision (e.g. sharing a bottle of wine). Hidden once at least
 * one companion is active — active chips live in `OverlayBar` at the top.
 */
export function WithSomeoneFooter({ overlays }: { overlays: CompanionControls }) {
  const [open, setOpen] = useState(false);

  if (overlays.companions.length > 0) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          overlays.clearError();
        }}
        aria-expanded={open}
        data-testid="overlay-with-btn"
        className="link-caps flex min-h-11 items-center text-muted-foreground hover:text-foreground"
      >
        {copy.withButton}
      </button>
      {open && <CompanionForm overlays={overlays} onClose={() => setOpen(false)} />}
    </div>
  );
}

/**
 * Scope row under `SearchBox` in the drawer on `/`:
 * - Always shows `At a bar` (or the active bar chip) to narrow options to a
 *   bar's menu.
 * - Shows removable `@handle ×` chips and `Add to table` only when a group
 *   overlay is active; starting a group lives quietly in `WithSomeoneFooter`.
 */
export function OverlayBar({
  overlays,
  e,
}: {
  overlays: OverlaysState;
  e: Pick<Explore, 'venue' | 'barName' | 'barHits' | 'nearby' | 'openBar' | 'leaveBar' | 'setQuery'>;
}) {
  const [pickingBar, setPickingBar] = useState(false);
  const [adding, setAdding] = useState(false);

  const activeBarLabel = e.barName ?? compass.atMenu.homeTitle;

  return (
    <div aria-label={copy.barLabel} className="mt-2.5 flex flex-col gap-2" data-testid="overlay-bar">
      <div className="flex flex-wrap items-center gap-1.5">
        {e.venue ? (
          <button
            type="button"
            onClick={() => {
              e.leaveBar();
              e.setQuery('');
              setPickingBar(false);
            }}
            aria-label={explore.leave(activeBarLabel)}
            className="chip border-secondary bg-secondary text-secondary-foreground"
            data-testid="where-chip-active"
          >
            {activeBarLabel} &times;
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPickingBar((v) => !v);
              setAdding(false);
            }}
            aria-expanded={pickingBar}
            className={cn('chip', pickingBar && 'border-foreground text-foreground')}
            data-testid="overlay-where-btn"
          >
            {copy.whereButton}
          </button>
        )}

        {overlays.companions.map((c) => (
          <button
            key={c.did}
            type="button"
            onClick={() => overlays.removeCompanion(c.did)}
            aria-label={copy.remove(`@${c.handle}`)}
            className="chip border-primary bg-primary text-card"
            data-testid={`companion-chip-${c.handle}`}
          >
            {overlays.companions.length === 1 ? copy.withChip(c.handle) : `@${c.handle}`} &times;
          </button>
        ))}

        {overlays.companions.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v);
              setPickingBar(false);
              overlays.clearError();
            }}
            aria-expanded={adding}
            className={cn('chip', adding && 'border-foreground text-foreground')}
            data-testid="overlay-with-btn"
          >
            {copy.addAnother}
          </button>
        )}
      </div>

      {/* Inline bar picker: Your bars first, then Bars near you, then Have a menu? */}
      {pickingBar && !e.venue && (
        <div className="border-y border-border py-3" data-testid="where-picker">
          {e.barHits.length > 0 && (
            <section className="mb-4">
              <SectionTitle>{compass.yourBars}</SectionTitle>
              <ol>
                {e.barHits.map((b) => (
                  <DrinkRow
                    key={b.name}
                    title={b.name}
                    figure={compass.barPours(b.pours)}
                    onSelect={() => {
                      e.openBar({ name: b.name });
                      setPickingBar(false);
                    }}
                  />
                ))}
              </ol>
            </section>
          )}

          <NearList
            nearby={e.nearby}
            onOpen={(b) => {
              e.openBar({ name: b.name, at: { lat: b.lat, lon: b.lon }, osmId: b.id });
              setPickingBar(false);
            }}
          />

          <button
            type="button"
            onClick={() => {
              e.openBar({ name: null });
              setPickingBar(false);
            }}
            className="link-caps mt-3 flex min-h-11 items-center text-secondary hover:underline hover:underline-offset-4"
          >
            {compass.haveMenu} &rarr;
          </button>
        </div>
      )}

      {adding && overlays.companions.length > 0 && (
        <CompanionForm overlays={overlays} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}
