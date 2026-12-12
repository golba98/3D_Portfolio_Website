import { use, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { EASE } from '../../config/motion';
import { desktopHash } from '../../app/desktopRoute';
import { isAppId } from '../../apps/registry';
import { PHONE_CONTAIN } from '../../config/cameraPoses';
import { TIMINGS } from '../../config/timings';
import { useDetectedDevice, useEntryDevice, type EntryDevice } from '../../hooks/useEntryDevice';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { debugFlags } from '../../lib/debugFlags';
import { useSceneLayout } from '../../store/sceneLayout';
import { resetShell, useShell } from '../../store/shell';
import { useWindows } from '../../store/windows';
import { usePhone } from '../phone/phoneStore';
import { loadDesktopShell, loadPhoneShell, preloadShell } from './shellLoader';
import styles from './Desktop.module.css';

/** The GNOME desktop or the phone OS. Until its code is in, this suspends, before the crossfade starts. */
function Shell({ entry }: { entry: EntryDevice }) {
  if (entry === 'monitor') {
    const { DesktopShell } = use(loadDesktopShell());
    return <DesktopShell />;
  }
  const { PhoneShell } = use(loadPhoneShell());
  return <PhoneShell />;
}

/** iPhone 15 Pro display, width / height, for when the model hasn't been measured (a deep link). */
const FALLBACK_PHONE_ASPECT = 393 / 852;

/**
 * The portfolio OS the visitor went into: the phone OS through the phone, the
 * GNOME desktop through the monitor. Crossfades in over the 3D device (or
 * straight in from a deep link).
 */
export default function Desktop() {
  const liveEntry = useEntryDevice();
  const liveDetected = useDetectedDevice();
  // Touch screens keep the shell they opened with.
  const touch = useMediaQuery('(pointer: coarse)');
  const [opened] = useState(() => ({ entry: liveEntry, detected: liveDetected }));
  const entry = touch ? opened.entry : liveEntry;
  const detected = touch ? opened.detected : liveDetected;
  const phoneScreen = useSceneLayout((s) => s.phoneScreen);
  const reducedMotion = useReducedMotion();
  // Dev `?handoff`: stay invisible over the held 3D frame until a test reveals the desktop.
  const [holding] = useState(() => debugFlags.holdHandoff());
  const [held, setHeld] = useState(holding);
  useEffect(() => {
    if (!holding) return;
    const hook = window as { __revealDesktop?: () => void };
    hook.__revealDesktop = () => setHeld(false);
    return () => {
      delete hook.__revealDesktop;
    };
  }, [holding]);
  // The next visit to the desktop starts over: locked again if it comes through the monitor.
  useEffect(() => resetShell, []);
  // A computer's window can be resized into the other shell: fetch it once this one is showing.
  useEffect(() => {
    if (touch) return;
    const timer = window.setTimeout(() => preloadShell(entry === 'monitor' ? 'phone' : 'monitor'), 2000);
    return () => window.clearTimeout(timer);
  }, [touch, entry]);
  useLayoutEffect(() => {
    function applyRoute() {
      const [base, shell, id, arg] = location.hash.split('/');
      if (base !== '#' || shell !== 'desktop') return;
      const app = id && isAppId(id) ? id : null;
      let destination = arg ?? '';
      try {
        destination = decodeURIComponent(destination);
      } catch {
        /* Show the unavailable project notice. */
      }
      const appArg = app === 'projects' ? destination : undefined;
      const canonical = desktopHash(app, appArg);
      if (location.hash !== canonical) {
        history.replaceState(history.state, '', location.pathname + location.search + canonical);
      }
      if (app) {
        const open = entry === 'phone' ? usePhone.getState().open : useWindows.getState().open;
        open(app, appArg);
      } else if (entry === 'phone') {
        // Closing the last app from the switcher lands here: leave the switcher open.
        if (usePhone.getState().active !== null) usePhone.getState().home();
      } else {
        useWindows.setState((state) => ({
          focusedId: null,
          overviewOpen: false,
          windows: state.windows.map((w) =>
            w.mode === 'minimized' ? w : { ...w, restoreMode: w.mode, mode: 'minimized' },
          ),
        }));
      }
    }
    applyRoute();
    window.addEventListener('hashchange', applyRoute);
    return () => window.removeEventListener('hashchange', applyRoute);
  }, [entry]);

  // The phone on a computer (chosen anyway): a phone-sized screen where the 3D phone's was.
  const framed = entry === 'phone' && detected === 'monitor';
  const frameVars = {
    '--phone-aspect': phoneScreen ? phoneScreen.width / phoneScreen.height : FALLBACK_PHONE_ASPECT,
    '--phone-frame-height': `${PHONE_CONTAIN.fill * 100}vh`,
  } as CSSProperties;

  // framer-motion follows the reduced-motion setting here too: movement becomes a cut, and fades stay.
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={styles.desktop}
        data-framed={framed || undefined}
        initial={{ opacity: 0 }}
        animate={{ opacity: held ? 0 : 1 }}
        transition={{
          duration: holding ? 0 : reducedMotion ? TIMINGS.reducedMotionFade : TIMINGS.desktopCrossfade,
          ease: EASE.out,
        }}
        onAnimationComplete={() => {
          if (!held) useShell.setState({ revealed: true });
        }}
      >
        {entry === 'monitor' ? (
          <Shell entry="monitor" />
        ) : (
          <div className={framed ? styles.phoneFrame : styles.phoneFill} style={frameVars}>
            <Shell entry="phone" />
          </div>
        )}
      </motion.div>
    </MotionConfig>
  );
}
