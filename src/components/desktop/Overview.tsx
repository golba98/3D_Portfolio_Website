import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, usePresence } from 'framer-motion';
import { getApp } from '../../apps/registry';
import { customisation } from '../../config/customisation';
import { DURATION, EASE, SPRING, STAGGER, TRANSITION, springTransition } from '../../config/motion';
import { useElementSize } from '../../hooks/useElementSize';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { hitLocation, openFileHit, searchFiles, type FileHit } from '../../lib/fileSearch';
import { windowPickerScale } from '../../lib/overviewLayout';
import { searchPortfolio, type SearchTarget } from '../../lib/portfolioSearch';
import { useShell } from '../../store/shell';
import { WORKSPACE_INSETS, useWindows } from '../../store/windows';
import type { AppId } from '../../types/apps';
import { SearchEntry } from '../adw/SearchEntry';
import { Symbolic } from '../icons/Symbolic';
import { AppIcon } from './AppIcon';
import { windowMotions } from './windowMotion';
import styles from './Overview.module.css';

/** Windows fade out of their slots while search or the app grid shows instead. */
const SEARCH_FADE = { delay: 0, duration: DURATION.base, ease: EASE.out };
/** Space between windows in the picker, and kept clear inside the workspace's edges. */
const PICKER_GAP = 32;
const PICKER_PADDING = 40;
/** The workspace card's corners (gnome-shell's workspace background, at overview size). */
const CARD_RADIUS = 20;

const RESULT = '[data-result]';

/** Activities: search, the workspace with its windows, and the app grid. */
export function Overview() {
  const open = useWindows((s) => s.overviewOpen);
  // Closing sends every window back from its slot to where it was.
  useLayoutEffect(() => {
    if (!open) {
      windowMotions.forEach((motion) => motion.setSlot(null));
      useShell.getState().setAppGrid(false);
    }
  }, [open]);
  return <AnimatePresence>{open && <OverviewPanel />}</AnimatePresence>;
}

function OverviewPanel() {
  const [query, setQuery] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const appGrid = useShell((s) => s.appGrid);
  const windows = useWindows((s) => s.windows);
  const overFullscreen = windows.some((w) => w.mode === 'fullscreen');
  const { open: openApp, setOverview } = useWindows.getState();
  // Non-modal, like GNOME's: the dock stays reachable from the keyboard. Once closing, it can't be reached at all.
  const present = useIsPresent();
  useFocusTrap(panel, present, false);

  const { apps, projects, best: portfolioBest } = searchPortfolio(query);
  const files = searchFiles(query);
  const searching = query.trim() !== '';
  const best: SearchTarget | FileHit | null = portfolioBest ?? files[0] ?? null;
  const close = (): void => setOverview(false);

  // Escape clears a search, then leaves Activities (from the dock too).
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOverview(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setOverview]);

  const launch = (target: SearchTarget | FileHit): void => {
    if ('node' in target) openFileHit(target, openApp);
    else if (target.kind === 'project') openApp('projects', target.id);
    else openApp(target.id);
  };

  // Up and Down (or Left and Right) step through the results; Up from the first goes back to the field.
  const onResultsKey = (event: KeyboardEvent<HTMLElement>): void => {
    const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
    if (!forward && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft') return;
    const results = Array.from(panel.current?.querySelectorAll<HTMLElement>(RESULT) ?? []);
    const index = results.findIndex((result) => result === document.activeElement);
    event.preventDefault();
    if (!forward && index <= 0) panel.current?.querySelector<HTMLElement>('input')?.focus();
    else results[Math.min(results.length - 1, index + (forward ? 1 : -1))]?.focus();
  };

  return (
    <div
      ref={panel}
      className={styles.overview}
      data-over-fullscreen={overFullscreen || undefined}
      data-blur={customisation.blurMyShell || undefined}
      role="dialog"
      aria-label="Activities"
      aria-hidden={!present || undefined}
      inert={!present}
    >
      <motion.div
        className={styles.backdrop}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TRANSITION.fade}
        onPointerDown={close}
      />
      <motion.div
        className={styles.top}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TRANSITION.fade}
      >
        <SearchEntry
          className={styles.search}
          value={query}
          onChange={setQuery}
          label="Search apps, projects and files"
          placeholder="Type to search"
          data-initial-focus
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && best) launch(best);
            if (event.key === 'ArrowDown' && searching) {
              event.preventDefault();
              panel.current?.querySelector<HTMLElement>(RESULT)?.focus();
            }
          }}
        />
        {!searching && <WorkspaceThumbnails onSelect={close} />}
      </motion.div>

      <WorkspaceView hidden={searching || appGrid} />
      {searching ? (
        <SearchResults
          query={query}
          apps={apps}
          projects={projects}
          files={files}
          best={best}
          onLaunch={launch}
          onKeyDown={onResultsKey}
        />
      ) : (
        appGrid && <AppGrid onLaunch={(id) => openApp(id)} />
      )}
    </div>
  );
}

/** The workspace strip under the search field: this workspace (with its windows drawn small) and an empty one. */
function WorkspaceThumbnails({ onSelect }: { onSelect: () => void }) {
  const windows = useWindows((s) => s.windows);
  return (
    <div className={styles.thumbnails}>
      <button type="button" className={styles.thumbnail} data-active aria-label="Workspace 1" onClick={onSelect}>
        {windows
          .filter((w) => w.mode !== 'minimized')
          .map((w) => {
            const box = windowMotions.get(w.id)?.laidOut;
            if (!box) return null;
            return (
              <span
                key={w.id}
                className={styles.miniWindow}
                style={{
                  left: `${(box.x / window.innerWidth) * 100}%`,
                  top: `${((WORKSPACE_INSETS.top + box.y) / window.innerHeight) * 100}%`,
                  width: `${(box.width / window.innerWidth) * 100}%`,
                  height: `${(box.height / window.innerHeight) * 100}%`,
                }}
              />
            );
          })}
      </button>
      <span className={styles.thumbnail} aria-hidden="true" />
    </div>
  );
}

/**
 * The workspace: the wallpaper in a rounded card that zooms out of the
 * desktop, with each window flown into a slot on it (windowMotion.ts).
 */
function WorkspaceView({ hidden }: { hidden: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const slots = useRef<HTMLDivElement>(null);
  const thumbs = useRef(new Map<AppId, HTMLElement>());
  const placed = useRef(false);
  const reducedMotion = useReducedMotion();
  const windows = useWindows((s) => s.windows);
  const openApp = useWindows((s) => s.open);
  const close = useWindows((s) => s.close);
  const size = useElementSize(box);
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const cardScale = size.width > 0 ? size.width / viewport.width : 0.6;
  const boxes = windows.map((w) => windowMotions.get(w.id)?.laidOut ?? w.bounds);
  const scale = windowPickerScale(
    boxes,
    { width: size.width - PICKER_PADDING * 2, height: size.height - PICKER_PADDING * 2 },
    PICKER_GAP,
    cardScale,
  );

  // The card zooms out of the desktop: it starts covering the screen exactly, like the wallpaper behind it.
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const zoom = useMotionValue(1);
  const radius = useMotionValue(CARD_RADIUS);
  const [present, safeToRemove] = usePresence();
  const fullScreen = (): { x: number; y: number; zoom: number } => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 0, y: 0, zoom: 1 };
    return {
      x: window.innerWidth / 2 - (rect.left + rect.width / 2),
      y: window.innerHeight / 2 - (rect.top + rect.height / 2),
      zoom: window.innerWidth / rect.width,
    };
  };
  const zoomTo = (target: { x: number; y: number; zoom: number }, corner: number) => {
    const transition = springTransition(SPRING.overview);
    return Promise.all([
      animate(x, target.x, transition),
      animate(y, target.y, transition),
      animate(zoom, target.zoom, transition),
      animate(radius, corner, transition),
    ]);
  };
  useLayoutEffect(() => {
    if (reducedMotion) return;
    const start = fullScreen();
    x.set(start.x);
    y.set(start.y);
    zoom.set(start.zoom);
    radius.set(0);
    void zoomTo({ x: 0, y: 0, zoom: 1 }, CARD_RADIUS);
    // Runs once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (present) return;
    if (reducedMotion) safeToRemove?.();
    else void zoomTo(fullScreen(), 0).then(() => safeToRemove?.());
    // Runs when Activities closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present]);

  // Each visible window flies from where it is into its slot (staggered the
  // first time), and follows its slot at once when the panel resizes.
  useLayoutEffect(() => {
    if (hidden) {
      windowMotions.forEach((motion) => motion.setSearching(true, SEARCH_FADE));
      return;
    }
    // Wait for the workspace's size, which sets the windows' scale.
    if (size.width === 0) return;
    const place = (instant: boolean): void => {
      let index = 0;
      for (const win of useWindows.getState().windows) {
        const motion = windowMotions.get(win.id);
        const thumb = thumbs.current.get(win.id);
        if (!motion || !thumb || win.mode === 'minimized') continue;
        const delay = placed.current ? 0 : Math.min(index * STAGGER.overviewWindow, STAGGER.overviewWindowMax);
        motion.setSlot(thumb.getBoundingClientRect(), { delay, instant: instant || reducedMotion });
        index += 1;
      }
      placed.current = true;
    };
    place(false);
    windowMotions.forEach((motion) => motion.setSearching(false, SEARCH_FADE));

    let frame = 0;
    const element = slots.current;
    let last = element ? `${element.clientWidth}x${element.clientHeight}` : '';
    // ResizeObserver also reports the size it starts with; only real changes move the windows.
    const resize = new ResizeObserver(() => {
      const next = element ? `${element.clientWidth}x${element.clientHeight}` : '';
      if (next === last) return;
      last = next;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => place(true));
    });
    if (element) resize.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
    };
  }, [hidden, windows, reducedMotion, scale, size.width]);

  return (
    <div className={styles.stage} data-hidden={hidden || undefined}>
      <div ref={box} className={styles.workspace}>
        <motion.div
          className={styles.card}
          aria-hidden="true"
          style={{ x, y, scale: zoom, borderRadius: radius, ['--card-scale' as string]: cardScale }}
        />
        <div className={styles.nextWorkspace} aria-hidden="true" />
        <section ref={slots} className={styles.windows} aria-label="Open windows" inert={hidden}>
          {windows.map((win, i) => {
            const app = getApp(win.appId);
            const minimized = win.mode === 'minimized';
            const bounds = boxes[i] ?? win.bounds;
            const title = win.title ?? app.title;
            return (
              <div key={win.id} className={styles.slot} data-minimized={minimized || undefined}>
                <button type="button" className={styles.slotButton} onClick={() => openApp(win.id)}>
                  {/* The window itself is drawn over this, scaled to fit. */}
                  <span
                    ref={(element) => {
                      if (element) thumbs.current.set(win.id, element);
                      else thumbs.current.delete(win.id);
                    }}
                    className={styles.thumb}
                    style={{ width: bounds.width * scale, height: bounds.height * scale }}
                  >
                    {minimized && <AppIcon app={app} size={64} />}
                  </span>
                  <span className={styles.slotIcon}>
                    <AppIcon app={app} size={40} />
                  </span>
                  <span className={styles.caption}>
                    {title}
                    {minimized && <span className={styles.captionNote}> · Minimized</span>}
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.slotClose}
                  aria-label={`Close ${title}`}
                  onClick={() => close(win.id)}
                >
                  <Symbolic name="window-close" />
                </button>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

/** The app grid: every app, 96px icons in rounded tiles. */
function AppGrid({ onLaunch }: { onLaunch: (id: AppId) => void }) {
  const reducedMotion = useReducedMotion();
  const apps = searchPortfolio('').apps;
  return (
    <ul className={styles.appGrid} aria-label="Apps">
      {apps.map((app, index) => (
        <motion.li
          key={app.id}
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...TRANSITION.fade, delay: reducedMotion ? 0 : index * STAGGER.appGrid }}
        >
          <button
            type="button"
            className={styles.appTile}
            aria-description={app.description}
            title={app.description}
            onClick={() => onLaunch(app.id)}
          >
            <AppIcon app={app} size={96} />
            <span className={styles.appTitle}>{app.title}</span>
          </button>
        </motion.li>
      ))}
    </ul>
  );
}

interface SearchResultsProps {
  query: string;
  apps: ReturnType<typeof searchPortfolio>['apps'];
  projects: ReturnType<typeof searchPortfolio>['projects'];
  files: readonly FileHit[];
  best: SearchTarget | FileHit | null;
  onLaunch: (target: SearchTarget | FileHit) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

const isBest = (best: SearchTarget | FileHit | null, target: SearchTarget | FileHit): boolean => {
  if (!best) return false;
  if ('node' in best || 'node' in target) return best === target;
  return best.kind === target.kind && best.id === target.id;
};

/** GNOME's search: matching apps as icons, then one boxed list per provider. */
function SearchResults({ query, apps, projects, files, best, onLaunch, onKeyDown }: SearchResultsProps) {
  const total = apps.length + projects.length + files.length;
  return (
    <motion.div
      className={styles.results}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={TRANSITION.fade}
      onKeyDown={onKeyDown}
    >
      <p className={total ? styles.visuallyHidden : styles.noResults} role="status">
        {total ? `${total} ${total === 1 ? 'result' : 'results'}` : `No results for “${query}”`}
      </p>
      {apps.length > 0 && (
        <section aria-label="App results">
          <ul className={styles.appResults}>
            {apps.map((app) => (
              <li key={app.id}>
                <button
                  type="button"
                  className={styles.appTile}
                  data-result
                  data-best={isBest(best, { kind: 'app', id: app.id }) || undefined}
                  onClick={() => onLaunch({ kind: 'app', id: app.id })}
                >
                  <AppIcon app={app} size={64} />
                  <span className={styles.appTitle}>{app.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {projects.length > 0 && (
        <section className={styles.provider} aria-label="Project results">
          <div className={styles.providerName} aria-hidden="true">
            <AppIcon app={getApp('projects')} size={48} />
            Projects
          </div>
          <ul className={styles.providerResults}>
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className={styles.result}
                  data-result
                  data-best={isBest(best, { kind: 'project', id: project.id }) || undefined}
                  onClick={() => onLaunch({ kind: 'project', id: project.id })}
                >
                  <span className={styles.resultIcon}>
                    <Symbolic name="applications-engineering" size={24} />
                  </span>
                  <span className={styles.resultText}>
                    <strong>{project.title}</strong>
                    <span>{project.role}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {files.length > 0 && (
        <section className={styles.provider} aria-label="File results">
          <div className={styles.providerName} aria-hidden="true">
            <AppIcon app={getApp('files')} size={48} />
            Files
          </div>
          <ul className={styles.providerResults}>
            {files.map((hit) => (
              <li key={hit.path.join('/')}>
                <button
                  type="button"
                  className={styles.result}
                  data-result
                  data-best={isBest(best, hit) || undefined}
                  onClick={() => onLaunch(hit)}
                >
                  <span className={styles.resultIcon}>
                    <Symbolic name={hit.node.kind === 'dir' ? 'folder' : 'text-x-generic'} size={24} />
                  </span>
                  <span className={styles.resultText}>
                    <strong>{hit.node.name}</strong>
                    <span>{hitLocation(hit)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </motion.div>
  );
}
