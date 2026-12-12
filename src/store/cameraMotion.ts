import { create } from 'zustand';
import type { ScreenRect } from '../types/scene';

interface CameraMotionState {
  /** The camera is moving. Resolution and effect changes wait until it stops. */
  moving: boolean;
}

/** Changes only when the camera starts or stops, never per frame. */
export const useCameraMotion = create<CameraMotionState>()(() => ({ moving: false }));

/** Runs `apply` now if the camera is still, otherwise as soon as it stops. Returns a cancel. */
export function whenCameraRests(apply: () => void): () => void {
  if (!useCameraMotion.getState().moving) {
    apply();
    return () => undefined;
  }
  const unsubscribe = useCameraMotion.subscribe((state) => {
    if (state.moving) return;
    unsubscribe();
    apply();
  });
  return unsubscribe;
}

/** Values the camera rig publishes each frame for the scene effects. Plain data, not React state. */
export const cameraFrame = {
  /** 0 → 1 through the flight into a screen, held at 1 on arrival; only meaningful while entering or inside. */
  approach: 0,
  /** The screen being flown into (the monitor's, or the phone's). */
  focus: null as ScreenRect | null,
  /** Where the intro's legs start and end along its path (0 … 1), for the chair. */
  introKnots: [0, 1 / 3, 2 / 3, 1] as readonly number[],
};
