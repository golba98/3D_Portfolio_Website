import { Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { poseFor } from '../../lib/cameraMath';
import { clamp } from '../../lib/math';
import { EFFECTS, RENDER } from '../../config/scene';
import { TIMINGS } from '../../config/timings';
import { debugFlags } from '../../lib/debugFlags';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { whenCameraRests } from '../../store/cameraMotion';
import { useExperience } from '../../store/experience';
import { LoadingScreen } from '../ui/LoadingScreen';
import { SceneLabels } from '../ui/SceneLabels';
import { WorldOverlay } from '../ui/WorldOverlay';
import { RenderBudget } from './RenderBudget';
import { SceneEffects } from './SceneEffects';
import { SetupScene } from './SetupScene';
import styles from './World.module.css';

/** The canvas hides once the desktop has fully crossfaded in over it. */
const HIDE_DELAY = Math.max(TIMINGS.desktopCrossfade, TIMINGS.reducedMotionFade) + TIMINGS.worldHideMargin;

/** Quality steps: 2 = scene effects at full resolution, 1 = full resolution, 0 = the tier's low resolution. */
const EFFECTS_LEVEL = 2;

/** The 3D landing: canvas plus its DOM overlays. Paused (not unmounted) while the desktop is open. */
export default function World() {
  const phase = useExperience((s) => s.phase);
  const sceneFailed = useExperience((s) => s.sceneFailed);
  const tier = useDeviceTier();
  const [dprMin, dprMax] = RENDER.dpr[tier];
  const reducedMotion = useReducedMotion();
  const finePointer = useMediaQuery('(pointer: fine)');
  // Scene effects: high tier with a mouse or trackpad only, never with reduced motion.
  const effectsAllowed = tier === 'high' && finePointer && !reducedMotion && EFFECTS.enabled && !debugFlags.noEffects();
  const topLevel = effectsAllowed ? EFFECTS_LEVEL : EFFECTS_LEVEL - 1;
  const top = useRef(topLevel);
  useEffect(() => {
    top.current = topLevel;
  }, [topLevel]);
  // Quality changes from the frame-rate budget wait until the camera is still,
  // so the picture never softens or shimmers mid-move.
  const [level, setLevel] = useState(topLevel);
  const requested = useRef(topLevel);
  const cancelPending = useRef<() => void>(() => undefined);
  const vignette = useRef<HTMLDivElement>(null);
  const stepQuality = useCallback((direction: -1 | 1): boolean => {
    const next = clamp(requested.current + direction, 0, top.current);
    if (next === requested.current) return false;
    requested.current = next;
    cancelPending.current();
    cancelPending.current = whenCameraRests(() => setLevel(next));
    return true;
  }, []);
  useEffect(() => () => cancelPending.current(), []);
  const dpr = level === 0 ? dprMin : dprMax;
  const effectsOn = effectsAllowed && level >= EFFECTS_LEVEL;
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const changed = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);
  const boardReady = useExperience((s) => s.boardReady);
  const shelfReady = useExperience((s) => s.shelfReady);
  const poemReady = useExperience((s) => s.poemReady);
  const settled =
    phase === 'exploring' ||
    (phase === 'viewing-board' && boardReady) ||
    (phase === 'viewing-shelf' && shelfReady) ||
    (phase === 'viewing-poem' && poemReady);
  const paused = phase === 'desktop';
  // Flying into the monitor ends on a frame that stays frozen behind the
  // desktop's crossfade, so render it at the display's full resolution,
  // whatever the tier cap or the performance monitor says. It stays that way
  // while paused: resizing the buffer would blank the frozen frame.
  const canvasDpr: number | [number, number] =
    phase === 'entering-monitor' || paused
      ? Math.min(window.devicePixelRatio || 1, 2)
      : [dprMin, Math.min(dpr, dprMax)];
  const initialPose = poseFor('introSide', window.innerWidth / Math.max(window.innerHeight, 1));

  return (
    <div
      className={styles.world}
      data-phase={phase}
      data-hold={debugFlags.holdHandoff() || undefined}
      style={{ '--world-hide-delay': `${HIDE_DELAY}s` } as CSSProperties}
      aria-hidden={paused || undefined}
      inert={paused}
    >
      <ErrorBoundary fallback={null} onError={() => sceneFailed('The 3D model failed to load.')}>
        <Canvas
          className={styles.canvas}
          dpr={canvasDpr}
          frameloop={paused || hidden ? 'never' : settled ? 'demand' : 'always'}
          camera={{ fov: initialPose.fov, near: RENDER.near, far: RENDER.far, position: [...initialPose.position] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            gl.toneMappingExposure = RENDER.toneMappingExposure;
          }}
          aria-label="3D model of Jordan's desk, chair, shelves and drawable whiteboard"
          role="img"
        >
          <RenderBudget onStep={stepQuality} />
          {effectsOn && <SceneEffects vignette={vignette} />}
          <Suspense fallback={null}>
            <SetupScene tier={tier} />
          </Suspense>
        </Canvas>
      </ErrorBoundary>
      {effectsOn && <div ref={vignette} className={styles.vignette} aria-hidden="true" />}
      <SceneLabels />
      <LoadingScreen />
      <WorldOverlay />
    </div>
  );
}
