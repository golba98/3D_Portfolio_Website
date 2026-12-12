import { Symbolic } from '../icons/Symbolic';
import type { SymbolicName } from '../icons/symbolicSet';
import { menuKeyHandler } from '../../lib/menuKeys';
import ui from './adw.module.css';

export interface View<T extends string> {
  id: T;
  label: string;
  icon: SymbolicName;
}

interface ViewSwitcherProps<T extends string> {
  views: readonly View<T>[];
  current: T | null;
  onSelect: (id: T) => void;
  label: string;
}

/** AdwViewSwitcher: the header bar's row of views. Left/Right move between them. */
export function ViewSwitcher<T extends string>({ views, current, onSelect, label }: ViewSwitcherProps<T>) {
  return (
    <nav className={ui.viewSwitcher} aria-label={label} onKeyDown={menuKeyHandler('horizontal', 'button')}>
      {views.map((view) => (
        <button
          key={view.id}
          type="button"
          className={ui.viewSwitcherButton}
          aria-current={view.id === current ? 'page' : undefined}
          onClick={() => onSelect(view.id)}
        >
          <Symbolic name={view.icon} />
          {view.label}
        </button>
      ))}
    </nav>
  );
}
