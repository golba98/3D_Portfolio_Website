import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { usePresence } from 'framer-motion';
import { DURATION, EASE, SPRING, WINDOW_MOTION } from '../../config/motion';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { AppId } from '../../types/apps';
import type { Bounds, DesktopWindow, WindowMode } from '../../types/windows';
import {
  WindowMotion,
  dockIconBox,
  fitInside,
  layoutBox,
  scaleAbout,
  windowMotions,
  workspaceRect,
  type Box,
  type Flying,
  type LaidOutMode,
  type Look,
  type Move,
} from './windowMotion';

const { visualDuration } = SPRING.window;
const [fadeOutFrom, fadeOutTo] = WINDOW_MOTION.fadeOut;

const JUMP: Move = { kind: 'jump' };
/** Maximise, tile, snap and restore: the frame reshapes in place. */
const RESHAPE: Move = { kind: 'spring', shape: SPRING.window };
/** Out of the dock icon (opening, un-minimising), fading in early. */
const OPEN: Move = {
  kind: 'spring',
  shape: SPRING.window,
  fade: { delay: 0, duration: visualDuration * WINDOW_MOTION.fadeIn, ease: EASE.out },
};
/** Into the dock icon, fading out late. */
const MINIMISE: Move = {
  kind: 'spring',
  shape: SPRING.window,
  fade: { delay: visualDuration * fadeOutFrom, duration: visualDuration * (fadeOutTo - fadeOutFrom), ease: EASE.in },
};
const CLOSE: Flying = { kind: 'tween', duration: DURATION.close, ease: EASE.in };
/** Reduced motion: windows appear and go with a short fade, and nothing moves. */
const FADE: Flying = { kind: 'tween', duration: DURATION.fast, ease: EASE.out };

/** A minimised window: shrunk into its dock icon (or, with none, a little smaller), and transparent. */
function hiddenLook(appId: AppId, layout: Box, radius: number, workspace: DOMRect, reduced: boolean): Look {
  if (reduced) return { box: layout, radius, opacity: 0 };
  const icon = dockIconBox(appId, workspace);
  const box = icon ? fitInside(layout, icon) : scaleAbout(layout, WINDOW_MOTION.fallbackScale);
  return { box, radius: radius * (box.width / layout.width), opacity: 0 };
}

/**
 * Animates a window between its states by transform (windowMotion.ts): out of
 * and back into its dock icon, between normal, maximised and tiled, and away
 * when closed. Drags, resizes and fullscreen follow at once.
 */
export function useWindowMotion(
  win: DesktopWindow,
  frameRef: RefObject<HTMLElement | null>,
  surfaceRef: RefObject<HTMLDivElement | null>,
  contentRef: RefObject<HTMLDivElement | null>,
  interacting: boolean,
): void {
  const reduced = useReducedMotion();
  const [isPresent, safeToRemove] = usePresence();
  const remove = useRef<(() => void) | null | undefined>(null);
  const last = useRef<{ mode: WindowMode; laidOut: LaidOutMode; bounds: Bounds } | null>(null);
  const { id, mode, bounds } = win;
  const laidOut: LaidOutMode = mode === 'minimized' ? (win.restoreMode ?? 'normal') : mode;

  useLayoutEffect(() => {
    remove.current = safeToRemove;
  });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const surface = surfaceRef.current;
    const content = contentRef.current;
    if (!frame || !surface || !content) return;
    let motion = windowMotions.get(id);
    if (!motion) {
      motion = new WindowMotion(frame, content, surface);
      windowMotions.set(id, motion);
    }
    const workspace = workspaceRect(frame);
    const layout = layoutBox(laidOut, bounds, workspace);
    const radius = parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0;
    const previous = last.current;
    last.current = { mode, laidOut, bounds };
    motion.setLayout(layout, radius, previous ? layoutBox(previous.laidOut, previous.bounds, workspace) : null);
    motion.minimized = mode === 'minimized';
    if (!isPresent) return;
    const hidden = (): Look => hiddenLook(id, layout, radius, workspace, reduced);

    if (motion.exiting) {
      // Reopened while it was closing: come back from wherever it got to.
      motion.exiting = false;
      motion.to(motion.shown(), reduced ? FADE : OPEN);
    } else if (!previous) {
      if (mode === 'minimized') {
        motion.to(hidden(), JUMP);
      } else {
        motion.startFrom(hidden());
        motion.to(motion.shown(), reduced ? FADE : OPEN);
      }
    } else if (mode === 'minimized') {
      motion.to(hidden(), previous.mode === 'minimized' ? JUMP : reduced ? FADE : MINIMISE);
    } else if (previous.mode === 'minimized') {
      // From the icon as it is now, unless it hasn't got there yet.
      if (!motion.flying) motion.startFrom(hidden());
      motion.to(motion.shown(), reduced ? FADE : OPEN);
    } else {
      const reshape =
        previous.mode !== mode && !interacting && !reduced && previous.mode !== 'fullscreen' && mode !== 'fullscreen';
      motion.to(motion.shown(), reshape ? RESHAPE : JUMP);
    }
  }, [id, mode, laidOut, bounds, reduced, isPresent, interacting, frameRef, surfaceRef, contentRef]);

  useEffect(() => {
    if (isPresent) return;
    let live = true;
    const motion = windowMotions.get(id);
    const done = motion
      ? motion.exit(reduced ? FADE : CLOSE, reduced ? 1 : WINDOW_MOTION.closeScale)
      : Promise.resolve();
    void done.then(() => {
      if (live) remove.current?.();
    });
    return () => {
      live = false;
    };
  }, [isPresent, id, reduced]);

  useLayoutEffect(
    () => () => {
      windowMotions.get(id)?.dispose();
      windowMotions.delete(id);
    },
    [id],
  );
}
