import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RENDER_BUDGET } from '../../config/scene';
import { useCameraMotion } from '../../store/cameraMotion';
import { useExperience } from '../../store/experience';
import type { ExperiencePhase } from '../../types/experience';

/** The flight into a screen renders at full resolution on purpose; it says nothing about the room view's budget. */
const MEASURED: ReadonlySet<ExperiencePhase> = new Set(['intro', 'exploring', 'viewing-board', 'viewing-shelf']);

interface RenderBudgetProps {
  /** -1: frames are dropping, step down. +1: there is headroom again. Returns whether anything changed. */
  onStep: (direction: -1 | 1) => boolean;
}

/**
 * Samples the frame rate only while the camera moves. On 'demand' a resting
 * scene draws a frame now and then, which a plain fps counter (like drei's
 * PerformanceMonitor) reads as a struggling GPU.
 */
export function RenderBudget({ onStep }: RenderBudgetProps) {
  const sample = useRef({ frames: 0, time: 0, slow: 0, fast: 0, best: 0, steps: 0 });

  useFrame((_, delta) => {
    const s = sample.current;
    const measuring =
      s.steps < RENDER_BUDGET.maxChanges &&
      useCameraMotion.getState().moving &&
      MEASURED.has(useExperience.getState().phase) &&
      delta > 0 &&
      delta < RENDER_BUDGET.gap;
    if (!measuring) {
      s.frames = 0;
      s.time = 0;
      return;
    }
    s.frames++;
    s.time += delta;
    if (s.time < RENDER_BUDGET.window) return;
    const fps = s.frames / s.time;
    s.frames = 0;
    s.time = 0;
    s.best = Math.max(s.best, fps);
    const fast = s.best > RENDER_BUDGET.highRefresh ? 1 : 0;
    if (fps < RENDER_BUDGET.slowBelow[fast]) {
      s.slow++;
      s.fast = 0;
    } else if (fps > RENDER_BUDGET.fastAbove[fast]) {
      s.fast++;
      s.slow = 0;
    } else {
      s.slow = 0;
      s.fast = 0;
    }
    if (s.slow >= RENDER_BUDGET.declineAfter || s.fast >= RENDER_BUDGET.inclineAfter) {
      if (onStep(s.slow > 0 ? -1 : 1)) s.steps++;
      s.slow = 0;
      s.fast = 0;
    }
  });

  return null;
}
