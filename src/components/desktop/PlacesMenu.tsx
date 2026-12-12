import { useId, useRef } from 'react';
import { HOME, HOME_PATH } from '../../data/filesystem';
import { menuKeyHandler } from '../../lib/menuKeys';
import { useShell } from '../../store/shell';
import { useWindows } from '../../store/windows';
import { Symbolic } from '../icons/Symbolic';
import { ShellPopover } from './shell/ShellPopover';
import menu from './shell/ShellPopover.module.css';
import styles from './TopBar.module.css';

const PLACES = [
  { label: 'Home', icon: 'user-home' as const, path: HOME_PATH },
  ...HOME.children
    .filter((node) => node.kind === 'dir')
    .map((node) => ({ label: node.name, icon: 'folder' as const, path: [...HOME_PATH, node.name] })),
];

/** The Places Status Indicator extension: jump straight to a folder in Files. */
export function PlacesMenu() {
  const button = useRef<HTMLButtonElement>(null);
  const open = useShell((s) => s.panel === 'places');
  const panelOpen = useShell((s) => s.panel !== null);
  const setPanel = useShell((s) => s.setPanel);
  const menuId = useId();

  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setPanel(open ? null : 'places')}
        onPointerEnter={() => panelOpen && !open && setPanel('places')}
      >
        Places
      </button>
      <ShellPopover
        open={open}
        onClose={() => setPanel(null)}
        anchor={button}
        id={menuId}
        label="Places"
        role="menu"
        align="start"
      >
        <div className={styles.placesList} onKeyDown={menuKeyHandler()}>
          {PLACES.map((place) => (
            <button
              key={place.label}
              type="button"
              role="menuitem"
              className={menu.item}
              onClick={() => {
                setPanel(null);
                useWindows.getState().open('files', place.path.join('/'));
              }}
            >
              <Symbolic name={place.icon} />
              <span className={menu.itemLabel}>{place.label}</span>
            </button>
          ))}
        </div>
      </ShellPopover>
    </>
  );
}
