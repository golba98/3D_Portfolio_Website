import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence } from 'framer-motion';
import { MONITOR_FOCUS } from '../../config/cameraPoses';
import { customisation } from '../../config/customisation';
import { STOCK_WALLPAPER, accentVars } from '../../config/theme';
import { isEditableTarget } from '../../lib/dom';
import { isLocked, useShell } from '../../store/shell';
import { useWindows } from '../../store/windows';
import { adwaitaSubstitute } from '../icons/adwaitaSubstitute';
import { IconSubstituteContext } from '../icons/iconSubstitute';
import { Dock } from './Dock';
import { FullscreenSupport } from './FullscreenSupport';
import { Overview } from './Overview';
import { TopBar } from './TopBar';
import { WindowManager } from './WindowManager';
import { DesktopShortcut } from './shell/DesktopShortcut';
import { LockScreen } from './shell/LockScreen';
import { ShellPortalContext } from './shell/portal';
import styles from './DesktopShell.module.css';

/** After unlocking, focus goes to the window in front, else the desktop, unless something else already has it. */
function focusDesktop(): void {
  const active = document.activeElement;
  if (active && active !== document.body && !active.closest('[inert]')) return;
  const target =
    document.querySelector<HTMLElement>('section[data-focused="true"]:not([inert])') ??
    document.querySelector<HTMLElement>('[data-desktop-shortcut]') ??
    document.querySelector<HTMLElement>('[data-launch-app]');
  target?.focus({ preventScroll: true });
}

/** Floating-window desktop for larger screens: GNOME, with the owner's changes (config/customisation.ts). */
export function DesktopShell() {
  const overviewOpen = useWindows((s) => s.overviewOpen);
  const setOverview = useWindows((s) => s.setOverview);
  const focusedId = useWindows((s) => s.focusedId);
  const fitToViewport = useWindows((s) => s.fitToViewport);
  const colorScheme = useShell((s) => s.colorScheme);
  const locked = useShell(isLocked);
  // The lock screen goes inert as it starts to leave, so focus moves on at once rather than after its fade.
  const wasLocked = useRef(locked);
  useLayoutEffect(() => {
    if (wasLocked.current && !locked) focusDesktop();
    wasLocked.current = locked;
  }, [locked]);
  const nightLight = useShell((s) => s.nightLight);
  const brightness = useShell((s) => s.brightness);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [screenRatio, setScreenRatio] = useState(() => window.innerWidth / window.innerHeight);

  useEffect(() => {
    const onResize = (): void => {
      fitToViewport();
      setScreenRatio(window.innerWidth / window.innerHeight);
    };
    fitToViewport();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitToViewport]);

  const previousApp = useRef(focusedId);
  useEffect(() => {
    if (!focusedId && previousApp.current) {
      document.querySelector<HTMLElement>(`[data-launch-app="${previousApp.current}"]`)?.focus({ preventScroll: true });
    }
    previousApp.current = focusedId;
  }, [focusedId]);

  useEffect(() => {
    let superAlone = false;
    const interrupt = (): void => {
      superAlone = false;
    };
    const onDown = (event: KeyboardEvent): void => {
      superAlone = event.key === 'Meta' || event.key === 'OS';
      const state = useWindows.getState();
      if (event.defaultPrevented || isLocked(useShell.getState())) return;
      const win = state.windows.find((w) => w.id === state.focusedId && w.mode !== 'minimized');
      // Without browser fullscreen (refused, or not supported) Esc is the way out.
      if (event.key === 'Escape' && win?.mode === 'fullscreen' && !document.fullscreenElement) {
        state.toggleFullscreen(win.id);
        return;
      }
      if (isEditableTarget(event.target)) return;
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !state.overviewOpen) {
        event.preventDefault();
        useShell.getState().setPanel(null);
        setOverview(true);
      }
    };
    const onUp = (event: KeyboardEvent): void => {
      if ((event.key === 'Meta' || event.key === 'OS') && superAlone && !isLocked(useShell.getState())) {
        useShell.getState().setPanel(null);
        setOverview(!useWindows.getState().overviewOpen);
      }
      superAlone = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('pointerdown', interrupt, true);
    window.addEventListener('wheel', interrupt, { capture: true, passive: true });
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', interrupt);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('pointerdown', interrupt, true);
      window.removeEventListener('wheel', interrupt, { capture: true });
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', interrupt);
    };
  }, [setOverview]);

  const shellVars = {
    '--screen-fill': MONITOR_FOCUS.fill,
    '--stock-wallpaper': STOCK_WALLPAPER.css,
    // Activities draws the workspace (and its thumbnails) at the screen's shape.
    '--screen-ratio': screenRatio,
    ...accentVars(customisation.accent, colorScheme),
  } as CSSProperties;

  return (
    <IconSubstituteContext.Provider value={adwaitaSubstitute}>
      <ShellPortalContext.Provider value={portal}>
        <div
          className={styles.shell}
          style={shellVars}
          data-desktop-scheme={colorScheme}
          data-wallpaper={customisation.wallpaper ? 'mine' : 'stock'}
        >
          {/* While locked, only the lock screen can be reached. */}
          <div className={styles.contents} inert={locked}>
            <TopBar />
            {/* Activities takes over: its slots stand for the windows, which can't be used underneath. */}
            <main className={styles.workspace} aria-label="Desktop" inert={overviewOpen}>
              {!focusedId && <DesktopShortcut />}
              <WindowManager />
            </main>
            <Overview />
            <Dock />
            <FullscreenSupport />
            <div ref={setPortal} className={styles.contents} />
          </div>
          <AnimatePresence initial={false}>{locked && <LockScreen key="lock" />}</AnimatePresence>
          {(nightLight || brightness < 100) && (
            <div
              className={styles.display}
              aria-hidden="true"
              data-night-light={nightLight || undefined}
              style={{ '--dim': ((100 - brightness) / 100) * 0.6 } as CSSProperties}
            />
          )}
        </div>
      </ShellPortalContext.Provider>
    </IconSubstituteContext.Provider>
  );
}
