import { forwardRef, type InputHTMLAttributes } from 'react';
import { Symbolic } from '../icons/Symbolic';
import ui from './adw.module.css';

interface SearchEntryProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name. */
  label: string;
}

/** GtkSearchEntry: Escape or the clear button empties it. */
export const SearchEntry = forwardRef<HTMLInputElement, SearchEntryProps>(function SearchEntry(
  { value, onChange, label, className, onKeyDown, ...rest },
  ref,
) {
  return (
    <div className={`${ui.entry} ${className ?? ''}`}>
      <Symbolic name="system-search" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            event.stopPropagation();
            onChange('');
          }
          onKeyDown?.(event);
        }}
        {...rest}
      />
      {value && (
        <button type="button" className={ui.entryClear} aria-label="Clear entry" onClick={() => onChange('')}>
          <Symbolic name="edit-clear" />
        </button>
      )}
    </div>
  );
});
