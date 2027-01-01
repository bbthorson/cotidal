import type { HandleSuggestion } from '@bbthorson/atproto-cf-auth/client';
import { cn } from '@/lib/utils';

/** An account's picture, or its first letter. */
export function Avatar({ name, avatar }: { name: string; avatar?: string }) {
  if (avatar) {
    return (
      <img
        src={avatar}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-9 w-9 shrink-0 rounded-full bg-muted object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-condensed text-ui font-bold uppercase text-foreground"
    >
      {name.charAt(0)}
    </span>
  );
}

/** The id of a suggestion, for the field's `aria-activedescendant`. */
export const suggestionId = (listboxId: string, index: number) => `${listboxId}-opt-${index}`;

/**
 * Accounts matching a handle field, under it: the listbox of a combobox. The
 * field owns the keys; a press here does not take its focus.
 */
export function HandleSuggestions({
  id,
  label,
  suggestions,
  activeIndex,
  onActive,
  onChoose,
}: {
  id: string;
  label: string;
  suggestions: readonly HandleSuggestion[];
  activeIndex: number;
  onActive: (index: number) => void;
  onChoose: (suggestion: HandleSuggestion) => void;
}) {
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-surface border border-foreground bg-card shadow-bar"
    >
      {suggestions.map((suggestion, index) => (
        <li
          key={suggestion.did}
          id={suggestionId(id, index)}
          role="option"
          aria-selected={index === activeIndex}
          onMouseEnter={() => onActive(index)}
          onClick={() => onChoose(suggestion)}
          className={cn(
            'flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0',
            index === activeIndex ? 'bg-muted' : 'hover:bg-muted'
          )}
        >
          <Avatar name={suggestion.displayName || suggestion.handle} avatar={suggestion.avatar} />
          <span className="flex min-w-0 flex-1 flex-col">
            {suggestion.displayName && <span className="truncate font-serif text-ui font-bold text-foreground">{suggestion.displayName}</span>}
            <span className="truncate text-meta text-muted-foreground">@{suggestion.handle}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
