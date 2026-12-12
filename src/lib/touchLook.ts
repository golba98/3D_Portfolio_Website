import { create } from 'zustand';
import { TOUCH_LOOK } from '../config/cameraPoses';
import { clamp } from './math';
import { springFromVisual, stepSpring, type Spring } from './spring';

/**
 * Touch look-around for the 3D desk. Phones can't hover, and a portrait
 * screen can't show the PC, the monitors and the board at once, so a finger
 * slides the camera along the desk and a pinch zooms. The camera rig reads
 * this every frame, so it is a plain mutable object rather than React state.
 */
export interface LookState {
  /** Metres along the desk (desk-space X) from the presentation pose; + is towards the board. */
  pan: number;
  /** Multiplier on the camera's distance from what it looks at. */
  zoom: number;
  /** Extra camera tilt, in degrees. */
  pitch: number;
  /** Pan speed, in metres per second: left over from a flick, or of a settle. */
  velocity: number;
  zoomVelocity: number;
  pitchVelocity: number;
  /** A finger is down and moving the camera. */
  dragging: boolean;
  /** The current (or last) touch moved far enough to be a drag rather than a tap. */
  dragged: boolean;
  /** Springing onto a stop, or back inside the pan range. */
  settle: { pan: number; zoom: number; pitch: number; spring: Spring } | null;
}

export const LOOK_LIMITS = {
  zoom: [0.75, 1.8] as const,
  pitch: 6,
  /** How far past the PC and the board the view may rest, in metres. */
  overscroll: 0.1,
};

export const look: LookState = {
  pan: 0,
  zoom: 1,
  pitch: 0,
  velocity: 0,
  zoomVelocity: 0,
  pitchVelocity: 0,
  dragging: false,
  dragged: false,
  settle: null,
};

const SETTLE = springFromVisual(TOUCH_LOOK.settle.visualDuration, TOUCH_LOOK.settle.bounce);
const BAND_RETURN = springFromVisual(TOUCH_LOOK.bandReturn.visualDuration, TOUCH_LOOK.bandReturn.bounce);

export type LookStop = 'pc' | 'phone' | 'monitor' | 'board';

/** Pan offsets that put each part of the setup in the middle of the view. */
export type LookStops = Record<LookStop, number>;

interface LookStopsState {
  stops: LookStops | null;
  /** The part of the setup the camera is currently closest to. */
  nearest: LookStop;
  /** Has the visitor dragged the view yet? Hides the "drag to look around" hint. */
  hintSeen: boolean;
  setStops: (stops: LookStops) => void;
  setNearest: (nearest: LookStop) => void;
  goTo: (stop: LookStop) => void;
  markHintSeen: () => void;
}

const HINT_KEY = 'look-hint-seen';

function readHintSeen(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export const useLookStops = create<LookStopsState>()((set, get) => ({
  stops: null,
  nearest: 'monitor',
  hintSeen: readHintSeen(),
  setStops: (stops) => set({ stops }),
  setNearest: (nearest) => {
    if (get().nearest !== nearest) set({ nearest });
  },
  goTo: (stop) => {
    const { stops } = get();
    if (!stops) return;
    if (reducedMotion()) Object.assign(look, { pan: stops[stop], zoom: 1, pitch: 0, velocity: 0, settle: null });
    else settleLook(stops[stop], SETTLE, 1, 0);
    set({ nearest: stop });
  },
  markHintSeen: () => {
    if (get().hintSeen) return;
    set({ hintSeen: true });
    try {
      window.localStorage.setItem(HINT_KEY, '1');
    } catch {
      // Storage can be unavailable (private mode); the hint just shows again next visit.
    }
  },
}));

/** The range the view can rest in: from just past the PC to just past the board. */
export function panRange(stops: LookStops): [number, number] {
  return [stops.pc - LOOK_LIMITS.overscroll, stops.board + LOOK_LIMITS.overscroll];
}

const band = (distance: number): number => {
  const { rubberBand: d, rubberBandStiffness: c } = TOUCH_LOOK;
  return (1 - 1 / ((distance * c) / d + 1)) * d;
};

const unband = (shown: number): number => {
  const { rubberBand: d, rubberBandStiffness: c } = TOUCH_LOOK;
  return (d / c) * (1 / (1 - Math.min(shown / d, 0.999)) - 1);
};

/** Where the view shows a finger-driven pan that has gone past the range: following less and less. */
export function rubberBand(raw: number, [lo, hi]: [number, number]): number {
  if (raw < lo) return lo - band(lo - raw);
  if (raw > hi) return hi + band(raw - hi);
  return raw;
}

/** The finger-driven pan that shows as `shown` (inverse of rubberBand). */
export function unRubberBand(shown: number, [lo, hi]: [number, number]): number {
  if (shown < lo) return lo - unband(lo - shown);
  if (shown > hi) return hi + unband(shown - hi);
  return shown;
}

/** Zoom and tilt stop hard at their limits. */
export function clampLookLens(): void {
  look.zoom = clamp(look.zoom, LOOK_LIMITS.zoom[0], LOOK_LIMITS.zoom[1]);
  look.pitch = clamp(look.pitch, -LOOK_LIMITS.pitch, LOOK_LIMITS.pitch);
}

function settleLook(pan: number, spring: Spring, zoom = look.zoom, pitch = look.pitch): void {
  look.settle = { pan, zoom, pitch, spring };
}

/**
 * The finger lifted with the view moving at `velocity`: spring back if it is
 * past the range, settle on a stop if the flick would end near one,
 * otherwise glide on and slow down.
 */
export function releaseLook(velocity: number, stops: LookStops | null): void {
  look.dragging = false;
  look.velocity = velocity;
  if (!stops) return;
  const range = panRange(stops);
  if (look.pan < range[0] || look.pan > range[1]) {
    settleLook(clamp(look.pan, range[0], range[1]), BAND_RETURN);
    return;
  }
  if (Math.abs(velocity) < TOUCH_LOOK.detentMinSpeed) return;
  const rest = look.pan + velocity / TOUCH_LOOK.flingDecay;
  const stop = stops[nearestStop(stops, rest)];
  if (Math.abs(stop - rest) <= TOUCH_LOOK.detentRadius) settleLook(stop, SETTLE);
}

const REST = 1e-4;

/**
 * Advances a flick or a settle by `dt` seconds. Returns true while the view
 * is still moving on its own.
 */
export function stepLook(stops: LookStops | null, dt: number): boolean {
  if (look.dragging || !stops) return false;
  const range = panRange(stops);
  const settle = look.settle;
  if (settle) {
    const lens = { omega: settle.spring.omega, zeta: 1 };
    [look.pan, look.velocity] = stepSpring(settle.spring, look.pan, look.velocity, settle.pan, dt);
    [look.zoom, look.zoomVelocity] = stepSpring(lens, look.zoom, look.zoomVelocity, settle.zoom, dt);
    [look.pitch, look.pitchVelocity] = stepSpring(lens, look.pitch, look.pitchVelocity, settle.pitch, dt);
    const resting =
      Math.abs(look.pan - settle.pan) < REST &&
      Math.abs(look.velocity) < REST * 10 &&
      Math.abs(look.zoom - settle.zoom) < REST &&
      Math.abs(look.pitch - settle.pitch) < REST * 100;
    if (resting) {
      Object.assign(look, { pan: settle.pan, zoom: settle.zoom, pitch: settle.pitch, settle: null });
      Object.assign(look, { velocity: 0, zoomVelocity: 0, pitchVelocity: 0 });
    }
    return true;
  }
  if (look.velocity !== 0) {
    const k = TOUCH_LOOK.flingDecay;
    const decay = Math.exp(-k * dt);
    look.pan += (look.velocity * (1 - decay)) / k;
    look.velocity *= decay;
    if (look.pan < range[0] || look.pan > range[1]) settleLook(clamp(look.pan, range[0], range[1]), BAND_RETURN);
    else if (Math.abs(look.velocity) < 0.01) look.velocity = 0;
    return true;
  }
  if (look.pan < range[0] || look.pan > range[1]) {
    settleLook(clamp(look.pan, range[0], range[1]), BAND_RETURN);
    return true;
  }
  return false;
}

/** The camera follows the finger closely while the view is driven by touch. */
export const lookDriven = (): boolean => look.dragging || look.settle !== null || look.velocity !== 0;

export function nearestStop(stops: LookStops, pan: number): LookStop {
  const entries = Object.entries(stops) as [LookStop, number][];
  return entries.reduce((best, entry) => (Math.abs(entry[1] - pan) < Math.abs(best[1] - pan) ? entry : best))[0];
}

/** A click on the scene counts only if it wasn't the end of a drag. `delta` is R3F's pointer travel in px. */
export function isTap(delta: number): boolean {
  return delta <= 10 && !look.dragged;
}

/** Back to the presentation view, e.g. when the intro plays again. */
export function resetLook(): void {
  Object.assign(look, {
    pan: 0,
    zoom: 1,
    pitch: 0,
    velocity: 0,
    zoomVelocity: 0,
    pitchVelocity: 0,
    dragging: false,
    dragged: false,
    settle: null,
  });
  useLookStops.getState().setNearest('monitor');
}
