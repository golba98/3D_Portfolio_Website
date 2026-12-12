import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { APPS } from '../../apps/registry';
import { customisation } from '../../config/customisation';
import { DOCK_MOTION, SPRING, springHop } from '../../config/motion';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { menuKeyHandler } from '../../lib/menuKeys';
import { useShell } from '../../store/shell';
import { WORKSPACE_INSETS, useWindows } from '../../store/windows';
import type { AppDefinition, AppId } from '../../types/apps';
import type { DesktopWindow } from '../../types/windows';
import { AppIcon } from './AppIcon';
import { ShellPopover } from './shell/ShellPopover';
import menu from './shell/ShellPopover.module.css';
import styles from './Dock.module.css';

/** The dock's icons, in 64px cells. */
const DOCK_ICON_SIZE = 56;

/** Rough dock width (Dock.module.css): cells, separator, padding. Only used to decide whether a window overlaps it. */
const DOCK_WIDTH = (APPS.length + 1) * (64 + 8) + 9 + 22;

/** An icon's hop when its app opens: the launch spring, kicked upwards. */
const LAUNCH_HOP = springHop(SPRING.launch);
const LAUNCH_FRAMES: Keyframe[] = LAUNCH_HOP.samples.map((y) => ({
  translate: `0 ${(-y * DOCK_MOTION.launchHeight).toFixed(2)}px`,
}));

/** Does this window cover the dock's spot at the bottom of the screen? */
function coversDock(win: DesktopWindow): boolean {
  if (win.mode === 'minimized') return false;
  if (win.mode !== 'normal') return true;
  const { x, y, width, height } = win.bounds;
  const dockLeft = (window.innerWidth - DOCK_WIDTH) / 2;
  const reachesDown = WORKSPACE_INSETS.top + y + height > window.innerHeight - WORKSPACE_INSETS.bottom;
  return reachesDown && x < dockLeft + DOCK_WIDTH && x + width > dockLeft;
}

/**
 * The app dock: my Dash to Dock, floating, with Blur my Shell behind it.
 * Clicking the focused app minimises it. It slides away when a window needs
 * its space (intellihide) and comes back when the pointer touches the bottom
 * edge; in Activities it stays up. Without Dash to Dock (stock GNOME) this is
 * the dash, shown in Activities only.
 */
export function Dock() {
  const windows = useWindows((s) => s.windows);
  const focusedId = useWindows((s) => s.focusedId);
  const overviewOpen = useWindows((s) => s.overviewOpen);
  const appGrid = useShell((s) => s.appGrid);
  const { open, minimize, setOverview } = useWindows.getState();
  const [revealed, setRevealed] = useState(false);
  const [menuFor, setMenuFor] = useState<AppId | null>(null);
  const [current, setCurrent] = useState(0);
  const dock = useRef<HTMLElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const menuAnchor = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();
  const reducedMotion = useReducedMotion();
  const lowTier = useDeviceTier() === 'low';

  // A newly opened app's icon hops once (on `translate`, so it adds to the hover lift).
  const running = useRef<Set<AppId> | null>(null);
  useEffect(() => {
    const ids = new Set(windows.map((w) => w.id));
    const before = running.current;
    running.current = ids;
    if (!before || reducedMotion) return;
    ids.forEach((id) => {
      if (before.has(id)) return;
      const icon = dock.current?.querySelector<HTMLElement>(`[data-launch-app="${id}"] img`);
      icon?.animate?.(LAUNCH_FRAMES, { duration: LAUNCH_HOP.duration * 1000, easing: 'linear' });
    });
  }, [windows, reducedMotion]);

  if (!customisation.dashToDock && !overviewOpen) return null;

  // Hide again once the pointer leaves both the dock and the reveal zone around it.
  const onLeave = (event: ReactPointerEvent<HTMLElement>): void => {
    const next = event.relatedTarget as Node | null;
    if (next instanceof Node && (dock.current?.contains(next) || zone.current?.contains(next))) return;
    setRevealed(false);
  };
  const covered = customisation.dashToDock && windows.some(coversDock);
  const fullscreen = windows.some((w) => w.mode === 'fullscreen');
  const hidden = covered && !revealed && !overviewOpen && menuFor === null;

  const onActivate = (id: AppId): void => {
    const win = windows.find((w) => w.id === id);
    if (win && focusedId === id && win.mode !== 'minimized') minimize(id);
    else open(id);
  };
  const showApps = (): void => {
    if (overviewOpen && appGrid) {
      setOverview(false);
      return;
    }
    useShell.getState().setAppGrid(true);
    setOverview(true);
  };
  const openMenu = (app: AppDefinition, button: HTMLButtonElement): void => {
    menuAnchor.current = button;
    setMenuFor(app.id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    menuKeyHandler('horizontal', 'button')(event);
  };

  const items: readonly (AppDefinition | 'show-apps')[] = [...APPS, 'show-apps'];
  const menuApp = menuFor ? APPS.find((app) => app.id === menuFor) : undefined;
  const menuWindow = menuFor ? windows.find((w) => w.id === menuFor) : undefined;

  return (
    <>
      {covered && !fullscreen && (
        <div
          ref={zone}
          className={styles.hotZone}
          data-revealed={revealed}
          onPointerEnter={() => setRevealed(true)}
          onPointerLeave={onLeave}
          aria-hidden="true"
        />
      )}
      <nav
        ref={dock}
        className={styles.dock}
        aria-label="Dock"
        data-hidden={hidden}
        data-overview={overviewOpen || undefined}
        data-style={customisation.dashToDock ? 'dock' : 'dash'}
        data-blur={(customisation.blurMyShell && !lowTier) || undefined}
        onPointerLeave={onLeave}
      >
        {/* One tab stop; the arrow keys move along it, as in a GTK toolbar. */}
        <ul className={styles.list} role="toolbar" aria-label="Favourites" onKeyDown={onKeyDown}>
          {items.map((item, index) => {
            const tabIndex = index === Math.min(current, items.length - 1) ? 0 : -1;
            if (item === 'show-apps') {
              return (
                <li key="show-apps" role="none" className={styles.showAppsItem}>
                  <span className={styles.separator} aria-hidden="true" />
                  <button
                    type="button"
                    className={styles.item}
                    aria-label="Show apps"
                    aria-pressed={overviewOpen && appGrid}
                    tabIndex={tabIndex}
                    onFocus={() => setCurrent(index)}
                    onClick={showApps}
                  >
                    <span className={styles.showApps} aria-hidden="true">
                      {Array.from({ length: 9 }, (_, i) => (
                        <span key={i} />
                      ))}
                    </span>
                    <span className={styles.label} aria-hidden="true">
                      Show Apps
                    </span>
                  </button>
                </li>
              );
            }
            const isRunning = windows.some((w) => w.id === item.id);
            return (
              <li key={item.id} role="none">
                <button
                  type="button"
                  className={styles.item}
                  data-launch-app={item.id}
                  data-running={isRunning}
                  aria-label={isRunning ? `${item.title} (open)` : item.title}
                  aria-haspopup="menu"
                  aria-expanded={menuFor === item.id}
                  aria-controls={menuFor === item.id ? menuId : undefined}
                  tabIndex={tabIndex}
                  onFocus={() => setCurrent(index)}
                  onClick={() => onActivate(item.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openMenu(item, event.currentTarget);
                  }}
                  onKeyDown={(event) => {
                    if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
                      event.preventDefault();
                      openMenu(item, event.currentTarget);
                    }
                  }}
                >
                  <AppIcon app={item} size={DOCK_ICON_SIZE} />
                  <span className={styles.label} aria-hidden="true">
                    {item.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <ShellPopover
        open={menuApp !== undefined}
        onClose={() => setMenuFor(null)}
        anchor={menuAnchor}
        id={menuId}
        label={menuApp ? `${menuApp.title} menu` : 'App menu'}
        role="menu"
        placement="above"
      >
        {menuApp && (
          <div className={styles.menuItems} onKeyDown={menuKeyHandler()}>
            {menuWindow && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className={menu.item}
                  onClick={() => {
                    setMenuFor(null);
                    open(menuApp.id);
                  }}
                >
                  <span className={menu.itemLabel}>{menuWindow.title ?? menuApp.title}</span>
                </button>
                <div className={menu.separator} role="separator" />
              </>
            )}
            {!menuWindow && (
              <button
                type="button"
                role="menuitem"
                className={menu.item}
                onClick={() => {
                  setMenuFor(null);
                  open(menuApp.id);
                }}
              >
                <span className={menu.itemLabel}>Open</span>
              </button>
            )}
            {menuWindow && (
              <button
                type="button"
                role="menuitem"
                className={menu.item}
                onClick={() => {
                  setMenuFor(null);
                  useWindows.getState().close(menuApp.id);
                }}
              >
                <span className={menu.itemLabel}>Quit</span>
              </button>
            )}
          </div>
        )}
      </ShellPopover>
    </>
  );
}
