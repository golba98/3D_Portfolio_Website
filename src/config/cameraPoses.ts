import type { GlideEase, GlideShape, SwayShape } from '../lib/cameraMotion';
import type { Vec3 } from '../types/scene';

/**
 * Named camera poses in desk space (see config/scene.ts). `monitorFocus` is
 * not listed: it is computed from the centre screen's real size and the
 * viewport aspect so the display always fills the window exactly.
 */
export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Which way is up on screen; world up (+Y) if left out. */
  up?: Vec3;
}

export type PoseName = 'introSide' | 'chairReach' | 'chairPass' | 'presentation';

interface PoseSet {
  /** Landscape windows (16:9 and wider). */
  wide: Record<PoseName, CameraPose>;
  /** Phone-portrait windows: higher and further back, centred on the main monitor. */
  narrow: Record<PoseName, CameraPose>;
}

export const CAMERA_POSES: PoseSet = {
  wide: {
    introSide: { position: [0.38, 1.02, 3.65], target: [0.45, 0.36, 0.1], fov: 44 },
    chairReach: { position: [0.16, 0.65, 2.33], target: [0.18, 0.12, 0.73], fov: 45 },
    chairPass: { position: [0.75, 0.55, 1.83], target: [0.45, 0.3, -0.18], fov: 50 },
    presentation: { position: [0.62, 0.6, 2.2], target: [0.55, 0.4, -0.34], fov: 52 },
  },
  narrow: {
    introSide: { position: [0.24, 1.18, 2.95], target: [0.24, 0.24, 0.1], fov: 56 },
    chairReach: { position: [0.12, 0.82, 2.45], target: [0.18, 0.13, 0.78], fov: 59 },
    chairPass: { position: [0.42, 0.82, 1.8], target: [0.22, 0.28, -0.22], fov: 58 },
    presentation: { position: [0.22, 0.98, 1.72], target: [0.2, 0.2, -0.2], fov: 56 },
  },
};

/**
 * Poses blend from `narrow` to `wide` as the aspect ratio (width / height)
 * goes from the first value to the second, so every window shape is framed.
 */
export const POSE_ASPECT_RANGE: readonly [narrow: number, wide: number] = [0.45, 1.75];

export const EXPLORE = {
  /** Max orbit around the presentation target from the pointer, in degrees. */
  yawRange: 6,
  pitchRange: 3,
  /** Pointer travel from the centre (0 … 1) that moves nothing, then the power of the response beyond it. */
  deadZone: 0.08,
  responsePower: 1.4,
  /** Seconds to settle when following the pointer. */
  smoothTime: 0.55,
  /** Seconds to settle while a finger drags, flicks or springs the view (lib/touchLook.ts). */
  dragSmoothTime: 0.1,
  /** At rest once this close to the goal (CSS px) and this slow (px/s): then it lands exactly and stops drawing. */
  restPixels: 0.05,
  restSpeed: 1,
} as const;

/**
 * The intro: one glide through these poses and on to the room view (the
 * presentation pose as the visitor will first see it), timed by how much the
 * view changes. The pointer's parallax blends in over the `parallax` window
 * of the move, so the hand-over to the room view is seamless.
 */
export const INTRO_PATH: { poses: readonly PoseName[]; ease: GlideEase; parallax: readonly [number, number] } = {
  poses: ['introSide', 'chairReach', 'chairPass'],
  ease: { accel: 0.25, decel: 0.38 },
  parallax: [0.55, 1],
};

/**
 * The chair is pulled out as the camera reaches for it and pushed back as the
 * camera passes. Windows are shares of the intro's legs (see INTRO_PATH).
 */
export const INTRO_CHAIR = {
  /** Out over this part of the first leg (introSide → chairReach). */
  out: [0.25, 1] as const,
  /** Back from this share of the second leg to this share of the third. */
  back: [0.93, 0.92] as const,
  /** Fully pulled out: metres along desk X and Z, and radians of turn. */
  offset: { x: 0.06, z: 0.43, yaw: 0.35 },
  /** Glides home on this spring after a skipped intro (seconds). */
  homeTime: 0.35,
} as const;

/** Scripted moves. The lens window lets the zoom lag or lead the dolly. */
export const CAMERA_MOVES: Record<'board' | 'shelf' | 'back' | 'enter' | 'leave', GlideShape> = {
  board: { accel: 0.3, decel: 0.45, lookEnd: 0.9, lens: { start: 0, end: 1, accel: 0.3, decel: 0.45 } },
  shelf: { accel: 0.3, decel: 0.45, lookEnd: 0.9, lens: { start: 0, end: 1, accel: 0.3, decel: 0.45 } },
  back: { accel: 0.3, decel: 0.45, lookEnd: 0.9, lens: { start: 0, end: 0.9, accel: 0.3, decel: 0.45 } },
  /** Into a screen: the lens narrows late and settles, so the dolly ends like a lens finding focus. */
  enter: { accel: 0.28, decel: 0.42, lookEnd: 0.85, lens: { start: 0.3, end: 1, accel: 0.18, decel: 0.62 } },
  /** Out of a screen: the lens widens first. */
  leave: { accel: 0.32, decel: 0.45, lookEnd: 0.9, lens: { start: 0, end: 0.7, accel: 0.35, decel: 0.45 } },
};

/** A faint drift while the room view sits idle under a mouse (high tier only). */
export const IDLE_SWAY: SwayShape = { yaw: 0.22, pitch: 0.12, yawPeriods: [9.7, 6.3], pitchPeriods: [12.9, 7.7] };

/** Touch look-around physics (lib/touchLook.ts). Distances are metres of pan. */
export const TOUCH_LOOK = {
  /** A flick's speed decays at this rate (per second). */
  flingDecay: 4,
  /** Past the pan range the view follows the finger less and less, up to this far. */
  rubberBand: 0.3,
  /** How stiff the band feels near the edge (UIScrollView uses 0.55). */
  rubberBandStiffness: 0.55,
  /** A flick that would come to rest this close to a stop settles on it. */
  detentRadius: 0.12,
  /** Slower releases than this (m/s) stay where they are. */
  detentMinSpeed: 0.15,
  /** Springs onto a stop: framer-style visual duration (s) and bounce. */
  settle: { visualDuration: 0.6, bounce: 0.15 },
  /** Springs back inside the range, without overshoot. */
  bandReturn: { visualDuration: 0.45, bounce: 0 },
  /** The phone is small, so the view moves in on it as it slides over. */
  phoneStopZoom: 0.72,
  /** How close (in metres of pan) the phone's zoom starts to apply. */
  phoneStopReach: 0.22,
  /** Margin around the board when the pan reaches it: width and height factors. */
  boardFit: [1.15, 1.3] as const,
} as const;

export const MONITOR_FOCUS = {
  /** Narrow lens at the screen = little perspective distortion. */
  fov: 22,
  /** <1 means the screen slightly overfills the viewport so no bezel is visible. */
  fill: 0.985,
} as const;

/**
 * Phones fly down onto the phone lying on the desk until its display covers
 * the real screen. Its display is nearly a phone's shape, so little is cropped.
 */
export const PHONE_FOCUS = {
  fov: 30,
  fill: 0.985,
} as const;

/**
 * A wide window can't be covered by a portrait phone screen, so there (the
 * visitor chose the phone anyway) the camera stops with the whole screen in
 * view, this tall a share of the window, and the phone OS opens in a frame
 * the same size (desktop/Desktop.module.css).
 */
export const PHONE_CONTAIN = {
  /** Wider than this (width / height), the phone is shown whole rather than filling the window. */
  minAspect: 0.75,
  /** Share of the window's height the phone's screen takes. Keep in sync with --phone-frame-height. */
  fill: 0.9,
} as const;
