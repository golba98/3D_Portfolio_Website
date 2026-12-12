import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getApp } from '../../apps/registry';
import { DURATION, EASE, STAGGER, TRANSITION } from '../../config/motion';
import { searchPortfolio, searchTargetTitle, type SearchTarget } from '../../lib/portfolioSearch';
import { ProjectSearchResults } from '../shell/ProjectSearchResults';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useWindows } from '../../store/windows';
import type { AppId } from '../../types/apps';
import { Icon } from '../icons/Icon';
import { AppIcon } from './AppIcon';
import { windowMotions } from './windowMotion';
import styles from './Overview.module.css';

/** Windows fade out of their slots while a search shows results instead. */
const SEARCH_FADE = { delay: 0, duration: DURATION.base, ease: EASE.out };

/** Activities overview: the open windows in slots, plus search and launch. */
export function Overview() {
  const open = useWindows((s) => s.overviewOpen);
  // Closing sends every window back from its slot to where it was.
  useLayoutEffect(() => {
    if (!open) windowMotions.forEach((motion) => motion.setSlot(null));
  }, [open]);
  return <AnimatePresence>{open && <OverviewPanel />}</AnimatePresence>;
}

function OverviewPanel() {
  const [query, setQuery] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const thumbs = useRef(new Map<AppId, HTMLElement>());
  const placed = useRef(false);
  const reducedMotion = useReducedMotion();
  const windows = useWindows((s) => s.windows);
  const overFullscreen = windows.some((w) => w.mode === 'fullscreen');
  const { open: openApp, setOverview } = useWindows.getState();
  useFocusTrap(panel, true);

  const { apps: results, projects, best } = searchPortfolio(query);
  const searching = query.trim() !== '';

  // Each visible window flies from where it is into its slot (staggered the
  // first time), and follows its slot at once when the panel scrolls or resizes.
  useLayoutEffect(() => {
    if (searching) {
      windowMotions.forEach((motion) => motion.setSearching(true, SEARCH_FADE));
      return;
    }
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
    const follow = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => place(true));
    };
    const element = panel.current;
    // ResizeObserver also reports the size it starts with; only real changes move the windows.
    let size = element ? `${element.clientWidth}x${element.clientHeight}` : '';
    const resize = new ResizeObserver(() => {
      const next = element ? `${element.clientWidth}x${element.clientHeight}` : '';
      if (next === size) return;
      size = next;
      follow();
    });
    if (element) resize.observe(element);
    element?.addEventListener('scroll', follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      element?.removeEventListener('scroll', follow);
    };
  }, [searching, windows, reducedMotion]);

  const close = (): void => setOverview(false);
  const launch = (target: SearchTarget): void => {
    if (target.kind === 'project') openApp('projects', target.id);
    else openApp(target.id);
  };

  return (
    <motion.div
      ref={panel}
      className={styles.overview}
      data-over-fullscreen={overFullscreen || undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Activities"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={TRANSITION.fade}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className={styles.search}>
        <Icon name="search" size={16} />
        <input
          type="search"
          value={query}
          placeholder="Search apps, projects or technologies"
          aria-label="Search apps and projects"
          data-initial-focus
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && best) launch(best);
          }}
        />
      </div>

      {!searching && windows.length > 0 && (
        <section className={styles.running} aria-label="Open windows">
          <h2>Open windows</h2>
          <div className={styles.slots}>
            {windows.map((win) => {
              const app = getApp(win.appId);
              const minimized = win.mode === 'minimized';
              const box = windowMotions.get(win.id)?.laidOut;
              return (
                <button
                  type="button"
                  key={win.id}
                  className={styles.slot}
                  data-minimized={minimized || undefined}
                  onClick={() => openApp(win.id)}
                >
                  {/* The window itself is drawn over this, scaled to fit. */}
                  <span
                    ref={(element) => {
                      if (element) thumbs.current.set(win.id, element);
                      else thumbs.current.delete(win.id);
                    }}
                    className={styles.thumb}
                    style={box ? { aspectRatio: `${box.width} / ${box.height}` } : undefined}
                  >
                    {minimized && <AppIcon app={app} size={48} />}
                  </span>
                  <span className={styles.caption}>
                    <AppIcon app={app} size={20} />
                    <span>
                      {win.title ?? app.title}
                      <small>{minimized ? 'Minimized · click to restore' : 'Click to switch'}</small>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <ProjectSearchResults
        projects={projects}
        best={best?.kind === 'project' ? best.id : undefined}
        onOpen={(id) => openApp('projects', id)}
      />
      {results.length > 0 ? (
        <ul className={styles.grid} aria-label="Apps">
          {results.map((app, index) => (
            <motion.li
              key={app.id}
              initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...TRANSITION.fade, delay: reducedMotion ? 0 : index * STAGGER.appGrid }}
            >
              <button
                type="button"
                className={styles.app}
                data-best={(best?.kind === 'app' && best.id === app.id) || undefined}
                aria-description={app.description}
                title={app.description}
                onClick={() => openApp(app.id)}
              >
                <AppIcon app={app} size={96} />
                <span className={styles.title}>{app.title}</span>
              </button>
            </motion.li>
          ))}
        </ul>
      ) : projects.length === 0 ? (
        <p className={styles.empty} role="status">
          No apps or projects match “{query}”.
        </p>
      ) : null}
      <p className={styles.hint}>
        {best ? `Enter opens ${searchTargetTitle(best)}` : 'Super or / opens Activities'} · Esc returns to the desktop
      </p>
    </motion.div>
  );
}
