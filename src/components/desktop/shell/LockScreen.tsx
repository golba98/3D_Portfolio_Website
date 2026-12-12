import { useRef, type KeyboardEvent } from 'react';
import { animate, motion, useIsPresent, useMotionValue, useTransform } from 'framer-motion';
import { customisation } from '../../../config/customisation';
import { LOCK_MOTION, SPRING, TRANSITION, springTransition } from '../../../config/motion';
import { useFocusTrap } from '../../../hooks/useFocusTrap';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useNow } from '../../../hooks/useNow';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { useSwipe } from '../../../hooks/useSwipe';
import { formatLockDate, formatTime } from '../../../lib/format';
import { useShell } from '../../../store/shell';
import { Symbolic } from '../../icons/Symbolic';
import { statusIcons } from './status';
import styles from './LockScreen.module.css';

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'OS', 'CapsLock', 'Tab', 'Fn']);

/**
 * GNOME's lock screen: the time and date over the blurred wallpaper. Any key,
 * a click, a scroll or a swipe up unlocks it (there's no password to ask for).
 */
export function LockScreen() {
  const now = useNow();
  const unlock = useShell((s) => s.unlock);
  const revealed = useShell((s) => s.revealed);
  const wired = useShell((s) => s.wired);
  const volume = useShell((s) => s.volume);
  const icons = statusIcons({ wired, volume });
  const touch = useMediaQuery('(pointer: coarse)');
  const reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  // Once unlocked it only fades away: nothing in it can be reached.
  const present = useIsPresent();
  useFocusTrap(root, present);

  // A swipe up drags the clock with it; let go far or fast enough and it unlocks.
  const drag = useMotionValue(0);
  const fade = useTransform(drag, [-400, 0], [0.4, 1]);
  const swiped = useRef(false);
  const swipe = useSwipe({
    axis: 'y',
    onMove: (offset) => {
      swiped.current = true;
      drag.set(Math.min(0, offset));
    },
    onEnd: (offset, velocity) => {
      if (-offset > LOCK_MOTION.swipeDistance || -velocity > LOCK_MOTION.swipeVelocity) unlock();
      else animate(drag, 0, springTransition(SPRING.window));
    },
    onCancel: () => {
      animate(drag, 0, springTransition(SPRING.window));
    },
  });

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (MODIFIERS.has(event.key) || event.repeat) return;
    event.preventDefault();
    unlock();
  };

  return (
    <motion.div
      ref={root}
      className={styles.lock}
      data-wallpaper={customisation.wallpaper ? 'mine' : 'stock'}
      role="dialog"
      aria-modal="true"
      aria-label="Lock screen"
      aria-hidden={!present || undefined}
      inert={!present}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={TRANSITION.lock}
      onKeyDown={onKey}
      onWheel={(event) => {
        if (event.deltaY !== 0) unlock();
      }}
    >
      <div className={styles.panel} aria-hidden="true">
        {icons.map((name) => (
          <Symbolic key={name} name={name} />
        ))}
      </div>
      <motion.div
        className={styles.stack}
        style={{ y: drag, opacity: fade }}
        exit={reducedMotion ? undefined : { y: -LOCK_MOTION.rise }}
        transition={TRANSITION.lock}
      >
        <time className={styles.time} dateTime={now.toISOString()}>
          {formatTime(now)}
        </time>
        <span className={styles.date}>{formatLockDate(now)}</span>
        {/* Once the desktop has faded in, GNOME waits a moment, then says how to unlock. */}
        <span className={styles.hint} data-shown={revealed || undefined}>
          {touch ? 'Swipe up to unlock' : 'Click or press a key to unlock'}
        </span>
      </motion.div>
      <button
        type="button"
        className={styles.unlock}
        aria-label="Unlock"
        data-initial-focus
        {...swipe}
        onClick={() => {
          if (swiped.current) {
            swiped.current = false;
            return;
          }
          unlock();
        }}
        onPointerDown={(event) => {
          swiped.current = false;
          swipe.onPointerDown(event);
        }}
      />
    </motion.div>
  );
}
