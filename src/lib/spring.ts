import { clamp } from './math';

/**
 * A damped spring: `omega` is the undamped angular frequency (rad/s) and
 * `zeta` the damping ratio (1 = critically damped, no overshoot).
 */
export interface Spring {
  omega: number;
  zeta: number;
}

/** framer-motion's `{ visualDuration, bounce }` spring, so CSS, framer and the camera agree. */
export function springFromVisual(visualDuration: number, bounce = 0): Spring {
  return { omega: (2 * Math.PI) / (visualDuration * 1.2), zeta: clamp(1 - bounce, 0.05, 1) };
}

/** A critically damped spring with SmoothDamp's time constant (maath's `smoothTime`). */
export function springFromSmoothTime(smoothTime: number): Spring {
  return { omega: 2 / Math.max(smoothTime, 1e-4), zeta: 1 };
}

/**
 * Advances a spring from `x` (moving at `v`) towards `goal` by `dt` seconds,
 * in closed form, so the result is the same at any frame rate.
 * Returns the new [position, velocity].
 */
export function stepSpring(spring: Spring, x: number, v: number, goal: number, dt: number): [number, number] {
  const { omega, zeta } = spring;
  const y = x - goal;
  if (dt <= 0) return [x, v];
  if (zeta >= 1 - 1e-6) {
    const decay = Math.exp(-omega * dt);
    const c = v + omega * y;
    return [goal + (y + c * dt) * decay, (v - omega * c * dt) * decay];
  }
  const a = zeta * omega;
  const b = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-a * dt);
  const cos = Math.cos(b * dt);
  const sin = Math.sin(b * dt);
  const position = goal + decay * (y * cos + ((v + a * y) / b) * sin);
  const velocity = decay * (v * cos - ((a * v + omega * omega * y) / b) * sin);
  return [position, velocity];
}

/** Position of a 0 → 1 spring released at rest, `t` seconds in (for keyframes and CSS linear()). */
export function springProgress(spring: Spring, t: number, initialVelocity = 0): number {
  return stepSpring(spring, 0, initialVelocity, 1, t)[0];
}

/**
 * How long a 0 → 1 spring takes to come within `epsilon` of 1 and stay there,
 * sampled every `step` seconds.
 */
export function springSettleTime(spring: Spring, epsilon = 0.0005, step = 1 / 240, initialVelocity = 0): number {
  let x = 0;
  let v = initialVelocity;
  let t = 0;
  let lastOutside = 0;
  while (t < 10) {
    t += step;
    [x, v] = stepSpring(spring, x, v, 1, step);
    if (Math.abs(1 - x) > epsilon || Math.abs(v) > epsilon * 10) lastOutside = t;
    else if (t - lastOutside > 0.25) break;
  }
  return lastOutside + step;
}
