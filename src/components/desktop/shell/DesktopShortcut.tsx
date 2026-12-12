import { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DESKTOP_SHORTCUT } from '../../../config/theme';
import { TRANSITION } from '../../../config/motion';
import { isLocked, useShell } from '../../../store/shell';
import styles from './DesktopShortcut.module.css';

const HINT_KEY = 'desktop-shortcut-hint-seen';
/** How long the hint stays if nothing else happens. */
const HINT_MS = 6000;

function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true;
  }
}

/**
 * The "View projects" icon on the desktop, styled like GNOME's desktop icons,
 * with a one-time "Start here" note beside it on a first visit.
 */
export function DesktopShortcut() {
  const hintId = useId();
  const ready = useShell((s) => s.revealed && !isLocked(s));
  const [seen] = useState(hintSeen);
  const [dismissed, setDismissed] = useState(false);
  const showHint = ready && !seen && !dismissed;

  useEffect(() => {
    if (!showHint) return;
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* It shows once per visit instead. */
    }
    const dismiss = (): void => setDismissed(true);
    const timer = window.setTimeout(dismiss, HINT_MS);
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('keydown', dismiss, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', dismiss, true);
    };
  }, [showHint]);

  return (
    <div className={styles.slot}>
      <a
        className={styles.shortcut}
        href="#/desktop/projects"
        data-desktop-shortcut
        aria-describedby={showHint ? hintId : undefined}
      >
        <img src={DESKTOP_SHORTCUT.icon} width={DESKTOP_SHORTCUT.iconSize} height={DESKTOP_SHORTCUT.iconSize} alt="" />
        <span className={styles.label}>{DESKTOP_SHORTCUT.label}</span>
      </a>
      <AnimatePresence>
        {showHint && (
          <motion.p
            id={hintId}
            className={styles.hint}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION.slide}
          >
            Start here
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
