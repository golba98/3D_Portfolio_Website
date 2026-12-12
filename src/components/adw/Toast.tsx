import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'framer-motion';
import { TRANSITION } from '../../config/motion';
import { Symbolic } from '../icons/Symbolic';
import { ToastContext } from './toastContext';
import styles from './Toast.module.css';

/** How long a toast stays (libadwaita's default is 5s). */
const TOAST_MS = 4000;

/** AdwToastOverlay: toasts slide up at the bottom of the window, one at a time. */
export function ToastOverlay({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const show = useCallback((text: string) => setToast((last) => ({ id: (last?.id ?? 0) + 1, text })), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={styles.overlay} role="status" aria-live="polite">
        <AnimatePresence>
          {toast && <Toast key={toast.id} text={toast.text} onDismiss={() => setToast(null)} />}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  // A dismissed toast only slides away: it's no longer announced or clickable.
  const present = useIsPresent();
  return (
    <motion.div
      className={styles.toast}
      aria-hidden={!present || undefined}
      inert={!present}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={TRANSITION.slide}
    >
      <span>{text}</span>
      <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={onDismiss}>
        <Symbolic name="window-close" />
      </button>
    </motion.div>
  );
}
