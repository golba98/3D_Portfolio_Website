import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { menuKeyHandler } from '../../lib/menuKeys';
import type { WindowMode } from '../../types/windows';
import { Symbolic } from '../icons/Symbolic';
import { useShellPortal } from './shell/portal';
import styles from './WindowMenu.module.css';

interface WindowMenuActions {
  maximize: () => void;
  tileLeft: () => void;
  tileRight: () => void;
  fullscreen: () => void;
  minimize: () => void;
  close: () => void;
}

interface WindowMenuProps {
  /** Pointer position, in viewport pixels. */
  x: number;
  y: number;
  mode: WindowMode;
  actions: WindowMenuActions;
  onDismiss: () => void;
}

/** GNOME Shell's window menu, from right-clicking a title bar: plain labels, a check by the active layout. */
export function WindowMenu({ x, y, mode, actions, onDismiss }: WindowMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const portal = useShellPortal();
  const [position, setPosition] = useState({ x, y });
  const restorable = mode === 'maximized' || mode === 'tiled-left' || mode === 'tiled-right';

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const menu = root.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    setPosition({ x: Math.min(x, window.innerWidth - width - 8), y: Math.min(y, window.innerHeight - height - 8) });
    menu.querySelector('button')?.focus();
  }, [x, y]);

  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) onDismiss();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onDismiss();
      }
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onDismiss);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onDismiss);
    };
  }, [onDismiss]);

  const items: ReadonlyArray<{ label: string; run: () => void; checked?: boolean } | 'separator'> = [
    { label: 'Minimise', run: actions.minimize },
    { label: restorable ? 'Restore' : 'Maximise', run: actions.maximize },
    { label: 'Tile Left', run: actions.tileLeft, checked: mode === 'tiled-left' },
    { label: 'Tile Right', run: actions.tileRight, checked: mode === 'tiled-right' },
    {
      label: mode === 'fullscreen' ? 'Leave Fullscreen' : 'Fullscreen',
      run: actions.fullscreen,
      checked: mode === 'fullscreen',
    },
    'separator',
    { label: 'Close', run: actions.close },
  ];

  return createPortal(
    <div
      ref={root}
      className={styles.menu}
      role="menu"
      aria-label="Window menu"
      style={{ left: position.x, top: position.y }}
      onKeyDown={menuKeyHandler()}
    >
      {items.map((item, i) =>
        item === 'separator' ? (
          <div key={`sep-${i}`} className={styles.separator} role="separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className={styles.item}
            aria-current={item.checked || undefined}
            onClick={() => {
              onDismiss();
              item.run();
            }}
          >
            <span className={styles.label}>{item.label}</span>
            {item.checked && <Symbolic name="object-select" />}
          </button>
        ),
      )}
    </div>,
    portal,
  );
}
