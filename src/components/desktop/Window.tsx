import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { getApp } from '../../apps/registry';
import { customisation } from '../../config/customisation';
import { isEditableTarget } from '../../lib/dom';
import { MIN_WINDOW_SIZE, WORKSPACE_INSETS, useWindows } from '../../store/windows';
import type { Bounds, DesktopWindow, SnapTarget } from '../../types/windows';
import { AppFrameContext, type WindowFrame } from '../adw/frame';
import { ToastOverlay } from '../adw/Toast';
import { Icon } from '../icons/Icon';
import { IconSubstituteContext } from '../icons/iconSubstitute';
import { AppHost } from './AppHost';
import { useWindowMotion } from './useWindowMotion';
import { WindowMenu } from './WindowMenu';
import { layoutStyle } from './windowMotion';
import styles from './Window.module.css';

type Edge = 'e' | 's' | 'w' | 'se' | 'sw';
const EDGES: readonly Edge[] = ['e', 's', 'w', 'se', 'sw'];

/** How far the pointer must travel before a maximised or tiled window comes loose. */
const PULL_OUT_DISTANCE = 8;
const DRAG_THRESHOLD = 3;
/** How close to a screen edge the pointer must be to snap. */
const SNAP_EDGE = 4;

/**
 * Stacking: fullscreen sits above the top bar (1000) and the dock (900). In
 * Activities, windows sit just above its panel (Overview.module.css: 950, or
 * 2100 over a fullscreen window), in their usual order.
 */
const FULLSCREEN_LAYER = 2000;
const OVERVIEW_LAYER = { normal: 960, overFullscreen: 2110 };

/** Where a window dragged to this pointer position would snap to, like GNOME's edge tiling. */
function snapTargetAt(x: number, y: number): SnapTarget | null {
  if (y <= WORKSPACE_INSETS.top + SNAP_EDGE) return 'maximized';
  if (x <= SNAP_EDGE) return 'tiled-left';
  if (x >= window.innerWidth - 1 - SNAP_EDGE) return 'tiled-right';
  return null;
}

interface WindowProps {
  win: DesktopWindow;
}

/**
 * One application window: frame, drag, resize and focus handling. Like
 * libadwaita, apps draw their own header bars (which drag the window and hold
 * its close button); only the terminal gets a separate kitty title strip.
 */
export function Window({ win }: WindowProps) {
  const app = getApp(win.appId);
  const focused = useWindows((s) => s.focusedId === win.id);
  const overview = useWindows((s) => s.overviewOpen);
  const overFullscreen = useWindows((s) => s.windows.some((w) => w.mode === 'fullscreen'));
  const rank = useWindows((s) => s.windows.filter((w) => w.z < win.z).length);
  const {
    focus,
    close,
    minimize,
    toggleMaximize,
    toggleFullscreen,
    tile,
    restore,
    snap,
    setSnapPreview,
    move,
    resize,
    open,
  } = useWindows.getState();
  const setTitle = useCallback((title: string) => useWindows.getState().setTitle(win.id, title), [win.id]);
  const title = win.title ?? app.title;
  // Without my kitty setup the terminal is a libadwaita app like the rest (Console's look).
  const kitty = app.chrome === 'kitty' && customisation.kittyTerminal;
  const chrome = kitty ? 'kitty' : 'adwaita';
  const [interacting, setInteracting] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const section = useRef<HTMLElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDivElement>(null);

  const { mode } = win;
  const minimized = mode === 'minimized';
  const fullscreen = mode === 'fullscreen';
  /** Maximised, tiled or fullscreen: square corners, no resize edges. */
  const docked = mode !== 'normal' && !minimized;
  const restorable = mode === 'maximized' || mode === 'tiled-left' || mode === 'tiled-right';
  /** Minimised windows keep the layout they'll come back to, so restoring doesn't reflow them. */
  const laidOut = minimized ? (win.restoreMode ?? 'normal') : mode;
  useWindowMotion(win, section, surface, zoom, interacting);

  // Move keyboard focus into a window when it comes to the front.
  useEffect(() => {
    if (focused && !minimized && !section.current?.contains(document.activeElement)) {
      section.current?.focus({ preventScroll: true });
    }
  }, [focused, minimized]);

  const startDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.button !== 0 || fullscreen || (event.target as HTMLElement).closest('button, a, input')) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    let origin = win.bounds;
    // A maximised or tiled window stays put until the pointer really moves.
    let loose = mode === 'normal';
    let dragging = false;
    setInteracting(true);

    const onMove = (e: PointerEvent): void => {
      const travelled = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (!dragging && travelled < DRAG_THRESHOLD) return;
      dragging = true;
      if (!loose) {
        if (travelled < PULL_OUT_DISTANCE) return;
        // Pull the window out from under the pointer, keeping the grab point
        // at the same fraction of its width, like GNOME.
        const rect = section.current?.getBoundingClientRect();
        const fraction = rect ? (start.x - rect.left) / rect.width : 0.5;
        origin = { ...win.bounds, x: start.x - fraction * win.bounds.width, y: 0 };
        restore(win.id);
        loose = true;
      }
      move(win.id, origin.x + e.clientX - start.x, origin.y + e.clientY - start.y);
      setSnapPreview(snapTargetAt(e.clientX, e.clientY));
    };
    const finish = (): void => {
      setInteracting(false);
      setSnapPreview(null);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', finish);
    };
    const onUp = (): void => {
      const target = useWindows.getState().snapPreview;
      finish();
      if (target) snap(win.id, target);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', finish);
  };

  const openMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if ((event.target as HTMLElement).closest('input, textarea, a[href], button')) return;
    event.preventDefault();
    focus(win.id);
    setMenu({ x: event.clientX, y: event.clientY });
  };

  const frame: WindowFrame = {
    kind: 'window',
    focused,
    mode,
    appTitle: app.title,
    startDrag,
    toggleMaximize: () => (restorable ? restore(win.id) : toggleMaximize(win.id)),
    toggleFullscreen: () => toggleFullscreen(win.id),
    openMenu,
    close: () => close(win.id),
  };

  const startResize =
    (edge: Edge) =>
    (event: ReactPointerEvent<HTMLElement>): void => {
      if (event.button !== 0) return;
      event.stopPropagation();
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      const start = { x: event.clientX, y: event.clientY };
      const origin = win.bounds;
      setInteracting(true);
      const onMove = (e: PointerEvent): void => {
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        const next: Bounds = { ...origin };
        if (edge.includes('e')) next.width = origin.width + dx;
        if (edge.includes('s')) next.height = origin.height + dy;
        if (edge.includes('w')) {
          const width = Math.max(MIN_WINDOW_SIZE.width, origin.width - dx);
          next.x = origin.x + origin.width - width;
          next.width = width;
        }
        resize(win.id, next);
      };
      const onUp = (): void => {
        setInteracting(false);
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    };

  const layer = overview
    ? (overFullscreen ? OVERVIEW_LAYER.overFullscreen : OVERVIEW_LAYER.normal) + rank
    : fullscreen
      ? FULLSCREEN_LAYER
      : win.z;

  return (
    <section
      ref={section}
      className={styles.window}
      data-focused={focused}
      data-chrome={kitty ? 'kitty' : undefined}
      data-mode={mode}
      data-layout={laidOut}
      data-interacting={interacting}
      aria-label={app.title}
      aria-hidden={minimized || undefined}
      inert={minimized}
      tabIndex={-1}
      style={{ ...layoutStyle(laidOut, win.bounds), zIndex: layer }}
      onKeyDown={(event) => {
        if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
          if (isEditableTarget(event.target)) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          setMenu({ x: rect.left + 16, y: rect.top + 32 });
        }
      }}
      onPointerDownCapture={() => focus(win.id)}
      onFocusCapture={() => focus(win.id)}
    >
      <div ref={surface} className={styles.surface}>
        <div ref={zoom} className={styles.zoom}>
          {kitty && !fullscreen && (
            // kitty draws its own plain glyphs, not the icon theme's.
            <IconSubstituteContext.Provider value={null}>
              <header
                className={styles.titlebar}
                onPointerDown={startDrag}
                onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && frame.toggleMaximize()}
                onContextMenu={openMenu}
              >
                <h2 className={styles.title}>{title}</h2>
                <button
                  type="button"
                  className={styles.control}
                  aria-label={restorable ? `Restore ${app.title}` : `Maximise ${app.title}`}
                  title={restorable ? 'Restore' : 'Maximise'}
                  onClick={() => (restorable ? restore(win.id) : toggleMaximize(win.id))}
                >
                  <Icon name={restorable ? 'restore' : 'maximize'} size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  className={styles.control}
                  aria-label={`Close ${app.title}`}
                  title="Close"
                  onClick={() => close(win.id)}
                >
                  <Icon name="close" size={16} strokeWidth={1.6} />
                </button>
              </header>
            </IconSubstituteContext.Provider>
          )}
          <div className={styles.content} data-chrome={chrome}>
            <AppFrameContext.Provider value={frame}>
              <ToastOverlay>
                <AppHost key={win.openCount} appId={win.appId} arg={win.arg} openApp={open} setTitle={setTitle} />
              </ToastOverlay>
            </AppFrameContext.Provider>
          </div>
        </div>
      </div>
      {!docked &&
        EDGES.map((edge) => (
          <div
            key={edge}
            className={styles.resize}
            data-edge={edge}
            onPointerDown={startResize(edge)}
            aria-hidden="true"
          />
        ))}
      {menu && (
        <WindowMenu
          x={menu.x}
          y={menu.y}
          mode={mode}
          onDismiss={() => {
            setMenu(null);
            section.current?.focus({ preventScroll: true });
          }}
          actions={{
            maximize: () => (restorable ? restore(win.id) : toggleMaximize(win.id)),
            tileLeft: () => tile(win.id, 'left'),
            tileRight: () => tile(win.id, 'right'),
            fullscreen: () => toggleFullscreen(win.id),
            minimize: () => minimize(win.id),
            close: () => close(win.id),
          }}
        />
      )}
    </section>
  );
}
