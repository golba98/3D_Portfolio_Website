import { springFromVisual, springSettleTime, stepSpring } from '../lib/spring';

/*
  The desktop's one motion language. styles/tokens.css carries the same values
  for CSS (tests/unit/motionTokens.test.ts keeps the two in step). Durations are
  seconds.
*/

export const DURATION = {
  fast: 0.12,
  base: 0.2,
  slow: 0.4,
  /** Menus and popovers dropping in. */
  popover: 0.14,
  /** Sidebar and page slides (adw SplitView). */
  slide: 0.22,
  /** A window closing: a short fade and shrink. */
  close: 0.16,
  /** How long the pointer rests on a dock icon before its name shows. */
  labelDelay: 0.15,
  /** The lock screen fading away on unlock (GNOME's CROSSFADE_TIME). */
  lock: 0.3,
  /** How long the lock screen waits before showing how to unlock (GNOME's HINT_TIMEOUT). */
  lockHintDelay: 4,
} as const;

export type Bezier = readonly [number, number, number, number];

export const EASE = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  in: [0.32, 0, 0.67, 0],
} as const satisfies Record<string, Bezier>;

/** framer-motion's spring description: roughly how long it looks, and how much it overshoots (0 = none). */
export interface SpringShape {
  visualDuration: number;
  bounce: number;
}

export const SPRING = {
  /** Maximise, tile, restore, open and minimise. */
  window: { visualDuration: 0.32, bounce: 0 },
  /** Windows flying into and out of Activities. */
  overview: { visualDuration: 0.36, bounce: 0 },
  /** Dock icons rising under the pointer. */
  dock: { visualDuration: 0.26, bounce: 0.15 },
  /** A dock icon's hop when its app opens. */
  launch: { visualDuration: 0.42, bounce: 0.3 },
} as const satisfies Record<string, SpringShape>;

export const STAGGER = {
  /** Between windows flying into Activities, and the most any one waits. */
  overviewWindow: 0.02,
  overviewWindowMax: 0.1,
  /** Between app icons appearing in the Activities grid. */
  appGrid: 0.015,
} as const;

export const WINDOW_MOTION = {
  /** Keyframes are sampled at this interval (s); the browser interpolates between them. */
  frame: 1 / 60,
  /** A window counts as arrived within this many pixels, moving slower than this many px/s. */
  restDistance: 0.1,
  restSpeed: 3,
  /** Opening or restoring: fade in over this share of the spring's visual duration. */
  fadeIn: 0.45,
  /** Minimising: fade out over this window of the spring's visual duration. */
  fadeOut: [0.35, 1],
  /** With no dock icon to fly to, a window shrinks to this and fades. */
  fallbackScale: 0.94,
  /** Closing shrinks a window to this as it fades. */
  closeScale: 0.96,
} as const;

export const DOCK_MOTION = {
  /** Peak height of the launch hop, in px. */
  launchHeight: 10,
} as const;

export const LOCK_MOTION = {
  /** On unlock the clock rises this far (px) as it fades (GNOME's FADE_OUT_TRANSLATION). */
  rise: 200,
  /** A swipe up unlocks past this distance (px) or this speed (px/ms). */
  swipeDistance: 120,
  swipeVelocity: 0.5,
} as const;

/** The phone OS keeps its own, slightly longer, iOS-like timings. */
export const PHONE_MOTION = {
  app: 0.3,
  appReduced: 0.15,
  release: 0.25,
  home: 0.24,
  switcherFade: 0.2,
  switcherZoom: 0.28,
  controlFade: 0.22,
  controlPanel: 0.26,
  sheet: 0.22,
} as const;

/**
 * A spring as framer-motion physics (stiffness, damping), not `visualDuration`:
 * framer ignores the current velocity for duration-based springs, and this
 * one keeps it when a move is interrupted.
 */
export function springTransition(shape: SpringShape) {
  const { omega, zeta } = springFromVisual(shape.visualDuration, shape.bounce);
  return { type: 'spring', stiffness: omega * omega, damping: 2 * zeta * omega, mass: 1 } as const;
}

/** framer-motion transitions for the tweens above. */
export const TRANSITION = {
  fade: { duration: DURATION.base, ease: EASE.out },
  popover: { duration: DURATION.popover, ease: EASE.out },
  slide: { duration: DURATION.slide, ease: EASE.out },
  quick: { duration: DURATION.fast, ease: EASE.out },
  lock: { duration: DURATION.lock, ease: EASE.out },
} as const;

/** Sampling interval for CSS `linear()` springs, like framer-motion's. */
const CSS_SPRING_STEP = 0.03;

/**
 * A 0 → 1 spring as a CSS `linear()` easing and the duration (ms) it needs to
 * settle, for transitions in stylesheets.
 */
export function cssSpring(shape: SpringShape): { duration: number; easing: string } {
  const spring = springFromVisual(shape.visualDuration, shape.bounce);
  const duration = Math.ceil(springSettleTime(spring, 0.001) * 100) / 100;
  const count = Math.max(2, Math.round(duration / CSS_SPRING_STEP));
  const points: number[] = [];
  for (let i = 0; i <= count; i += 1) {
    points.push(i === count ? 1 : Number(stepSpring(spring, 0, 0, 1, (i / count) * duration)[0].toFixed(4)));
  }
  return { duration: Math.round(duration * 1000), easing: `linear(${points.join(', ')})` };
}

export const bezierCss = (ease: Bezier): string => `cubic-bezier(${ease.join(', ')})`;

/**
 * A hop: the spring kicked from rest and settling back, sampled every `step`
 * seconds and scaled so the peak is 1. Returns the samples and their duration.
 */
export function springHop(shape: SpringShape, step = 1 / 60): { duration: number; samples: number[] } {
  const spring = springFromVisual(shape.visualDuration, shape.bounce);
  const raw: number[] = [];
  for (let t = 0; t <= 2; t += step) raw.push(stepSpring(spring, 0, 1, 0, t)[0]);
  const peak = Math.max(...raw.map(Math.abs));
  // Drop the tail once it stays within 0.2% of the peak.
  let end = raw.length - 1;
  while (end > 1 && Math.abs(raw[end - 1] ?? 0) < peak * 0.002) end -= 1;
  const samples = raw.slice(0, end + 1).map((x) => x / peak);
  samples[samples.length - 1] = 0;
  return { duration: (samples.length - 1) * step, samples };
}
