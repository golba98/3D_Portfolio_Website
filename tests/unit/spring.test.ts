import { describe, expect, it } from 'vitest';
import { spring as framerSpring } from 'framer-motion';
import { stepScalar } from '../../src/lib/cameraMotion';
import { springFromSmoothTime, springFromVisual, springProgress, stepSpring } from '../../src/lib/spring';

describe('stepSpring', () => {
  it('gives the same answer at any frame rate', () => {
    for (const spring of [springFromSmoothTime(0.55), springFromVisual(0.32, 0.15)]) {
      const run = (hz: number) => {
        let x = 0;
        let v = 1.5;
        for (let i = 0; i < hz; i++) [x, v] = stepSpring(spring, x, v, 2, 1 / hz);
        return [x, v];
      };
      const [x60, v60] = run(60);
      const [x120, v120] = run(120);
      const [x144, v144] = run(144);
      expect(x60).toBeCloseTo(x120!, 12);
      expect(v60).toBeCloseTo(v120!, 12);
      expect(x60).toBeCloseTo(x144!, 12);
      expect(v60).toBeCloseTo(v144!, 12);
    }
  });

  it('does not overshoot when critically damped, and barely at bounce 0.15', () => {
    const peak = (spring: ReturnType<typeof springFromVisual>) => {
      let max = 0;
      for (let t = 0; t < 3; t += 1 / 240) max = Math.max(max, springProgress(spring, t));
      return max;
    };
    expect(peak(springFromVisual(0.32, 0))).toBeLessThanOrEqual(1);
    expect(peak(springFromVisual(0.6, 0.15))).toBeGreaterThan(1);
    expect(peak(springFromVisual(0.6, 0.15))).toBeLessThan(1.01);
  });

  it('matches framer-motion springs, so CSS, framer and WAAPI agree', () => {
    for (const [duration, bounce] of [
      [0.32, 0],
      [0.26, 0.15],
      [0.5, 0.3],
    ] as const) {
      const ours = springFromVisual(duration, bounce);
      const theirs = framerSpring({ keyframes: [0, 1], visualDuration: duration, bounce });
      for (let ms = 0; ms <= 1000; ms += 25) {
        // framer snaps to the end once it is within its rest threshold.
        const { done, value } = theirs.next(ms);
        if (!done) expect(springProgress(ours, ms / 1000)).toBeCloseTo(value, 4);
      }
    }
  });

  it('lands exactly on the goal once it is close and slow enough', () => {
    const motion = { value: 0, velocity: 0 };
    const spring = springFromSmoothTime(0.18);
    let steps = 0;
    while (stepScalar(spring, motion, 1, 1 / 60, 1e-3) && steps < 600) steps++;
    expect(motion.value).toBe(1);
    expect(motion.velocity).toBe(0);
    expect(steps).toBeLessThan(120);
  });
});
