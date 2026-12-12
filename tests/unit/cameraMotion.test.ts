import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { CAMERA_MOVES, EXPLORE, INTRO_PATH, type CameraPose } from '../../src/config/cameraPoses';
import { TIMINGS } from '../../src/config/timings';
import { createCameraState, poseFor, type CameraState } from '../../src/lib/cameraMath';
import {
  carryFactor,
  createOrbit,
  createOrbitVelocity,
  easeGlide,
  easeGlideSlope,
  evaluateGlide,
  fromOrbit,
  PosePath,
  shapeParallax,
  stepOrbitSpring,
  toOrbit,
  visualStep,
  type OrbitState,
} from '../../src/lib/cameraMotion';

const ASPECTS = [0.46, 1, 1.78];
const introKeys = (aspect: number): CameraPose[] => [
  ...INTRO_PATH.poses.map((name) => poseFor(name, aspect)),
  poseFor('presentation', aspect),
];
const state = (pose: CameraPose): CameraState => createCameraState(pose);

describe('easeGlide', () => {
  const ease = INTRO_PATH.ease;

  it('runs from 0 to 1, starting and ending at rest', () => {
    expect(easeGlide(0, ease)).toBe(0);
    expect(easeGlide(1, ease)).toBe(1);
    expect(easeGlideSlope(0, ease)).toBe(0);
    expect(easeGlideSlope(1, ease)).toBe(0);
    expect(easeGlideSlope(1e-6, ease)).toBeLessThan(1e-6);
  });

  it('never goes backwards and its slope is continuous', () => {
    let previous = 0;
    let previousSlope = 0;
    for (let i = 1; i <= 2000; i++) {
      const t = i / 2000;
      const value = easeGlide(t, ease);
      expect(value).toBeGreaterThanOrEqual(previous);
      const slope = easeGlideSlope(t, ease);
      expect(Math.abs(slope - previousSlope)).toBeLessThan(0.01);
      // The slope really is the derivative.
      expect((value - previous) * 2000).toBeCloseTo(easeGlideSlope(t - 0.00025, ease), 2);
      previous = value;
      previousSlope = slope;
    }
  });

  it('keeps peak speed below an ease-in-out sine of the same length', () => {
    const peak = Math.max(...Array.from({ length: 1001 }, (_, i) => easeGlideSlope(i / 1000, ease)));
    expect(peak).toBeLessThan(Math.PI / 2);
  });
});

describe('intro path', () => {
  it('passes through every pose, ending exactly on the room view', () => {
    for (const aspect of ASPECTS) {
      const keys = introKeys(aspect);
      const path = new PosePath(keys);
      const out = state(keys[0]!);
      path.knots.forEach((knot, i) => {
        path.evaluate(knot, out);
        const key = keys[i]!;
        out.position.toArray().forEach((v, axis) => expect(v).toBeCloseTo(key.position[axis]!, 9));
        out.target.toArray().forEach((v, axis) => expect(v).toBeCloseTo(key.target[axis]!, 9));
        expect(out.fov).toBeCloseTo(key.fov, 9);
      });
      expect(path.paramAt(0)).toBe(0);
      expect(path.paramAt(1)).toBe(1);
    }
  });

  it('is smooth through the poses (no corner at any of them)', () => {
    for (const aspect of ASPECTS) {
      const keys = introKeys(aspect);
      const path = new PosePath(keys);
      const [a, b, c] = [state(keys[0]!), state(keys[0]!), state(keys[0]!)];
      const h = 1e-5;
      for (const knot of path.knots.slice(1, -1)) {
        path.evaluate(knot - h, a);
        path.evaluate(knot, b);
        path.evaluate(knot + h, c);
        const before = b.position.clone().sub(a.position).divideScalar(h);
        const after = c.position.clone().sub(b.position).divideScalar(h);
        expect(before.distanceTo(after)).toBeLessThan(1e-3 * Math.max(before.length(), 1));
        const aimBefore = b.target.clone().sub(a.target).divideScalar(h);
        const aimAfter = c.target.clone().sub(b.target).divideScalar(h);
        expect(aimBefore.distanceTo(aimAfter)).toBeLessThan(1e-3 * Math.max(aimBefore.length(), 1));
      }
    }
  });

  it('glides with one rise and one fall in on-screen speed, at 60 Hz and 120 Hz alike', () => {
    for (const aspect of ASPECTS) {
      const path = new PosePath(introKeys(aspect));
      const speeds = (hz: number): number[] => {
        const steps = Math.round(TIMINGS.introMove * hz);
        const previous = state(introKeys(aspect)[0]!);
        const current = state(introKeys(aspect)[0]!);
        const out: number[] = [];
        for (let i = 1; i <= steps; i++) {
          path.evaluate(path.paramAt(easeGlide(i / steps, INTRO_PATH.ease)), current);
          out.push(visualStep(previous, current) * hz);
          previous.position.copy(current.position);
          previous.target.copy(current.target);
          previous.fov = current.fov;
        }
        return out;
      };
      for (const hz of [60, 120]) {
        const v = speeds(hz);
        const peak = Math.max(...v);
        const top = v.indexOf(peak);
        // Rises to the cruise, then only falls: no slowdown and pick-up mid-path.
        for (let i = 1; i <= top; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]! - 0.02 * peak);
        for (let i = top + 1; i < v.length; i++) expect(v[i]!).toBeLessThan(v[i - 1]! + 0.02 * peak);
        // Never stops between the ends.
        expect(Math.min(...v.slice(hz * 0.5, v.length - hz * 0.5))).toBeGreaterThan(0.1 * peak);
      }
      // Position is a function of time only, not of the frame rate.
      const at = (hz: number, frame: number): Vector3 => {
        const out = state(introKeys(aspect)[0]!);
        path.evaluate(path.paramAt(easeGlide(frame / (TIMINGS.introMove * hz), INTRO_PATH.ease)), out);
        return out.position;
      };
      expect(at(60, 100).distanceTo(at(120, 200))).toBeLessThan(1e-12);
    }
  });
});

describe('glide', () => {
  const room = createCameraState(poseFor('presentation', 1.6));
  const screen = createCameraState({ position: [0.55, 0.45, 0.6], target: [0.55, 0.45, -0.4], fov: 22 });
  const orbit = (s: CameraState): OrbitState => toOrbit(s, createOrbit());
  const shape = CAMERA_MOVES.enter;
  const duration = TIMINGS.enterMonitor;

  it('starts at the carried velocity and lands exactly, at rest, on the goal', () => {
    const velocity = createOrbitVelocity();
    velocity.target.set(0.4, -0.1, 0.2);
    velocity.angular.set(0, 0.3, 0);
    velocity.logDistance = 0.2;
    velocity.fov = 3;
    const glide = { from: orbit(room), velocity, duration, shape, carryTime: TIMINGS.carryFade };
    const goal = orbit(screen);
    const h = 1e-5;
    const a = evaluateGlide(glide, goal, 0, createOrbit());
    const b = evaluateGlide(glide, goal, h, createOrbit());
    expect(b.target.clone().sub(a.target).divideScalar(h).distanceTo(velocity.target)).toBeLessThan(1e-3);
    expect((b.logDistance - a.logDistance) / h).toBeCloseTo(0.2, 3);
    expect((b.fov - a.fov) / h).toBeCloseTo(3, 3);
    const turned = new Quaternion().multiplyQuaternions(b.rotation, a.rotation.clone().invert());
    expect((2 * Math.asin(Math.min(1, Math.hypot(turned.x, turned.y, turned.z)))) / h).toBeCloseTo(0.3, 3);

    const end = evaluateGlide(glide, goal, duration, createOrbit());
    expect(end.target.distanceTo(goal.target)).toBe(0);
    expect(end.logDistance).toBe(goal.logDistance);
    expect(end.fov).toBe(goal.fov);
    expect(Math.abs(end.rotation.dot(goal.rotation))).toBeCloseTo(1, 12);
    const late = evaluateGlide(glide, goal, duration - h, createOrbit());
    expect(late.target.distanceTo(end.target) / h).toBeLessThan(1e-3);
  });

  it('finishes turning early and narrows the lens late', () => {
    const glide = { from: orbit(room), velocity: createOrbitVelocity(), duration, shape, carryTime: TIMINGS.carryFade };
    const goal = orbit(screen);
    const atLookEnd = evaluateGlide(glide, goal, duration * shape.lookEnd, createOrbit());
    expect(Math.abs(atLookEnd.rotation.dot(goal.rotation))).toBeCloseTo(1, 9);
    const early = evaluateGlide(glide, goal, duration * shape.lens.start, createOrbit());
    expect(early.fov).toBe(room.fov);
    const startDistance = Math.exp(orbit(room).logDistance);
    expect(Math.exp(early.logDistance)).toBeLessThan(startDistance - 0.1);
    // At every moment the lens has come a smaller share of its way than the dolly.
    for (let i = 1; i < 100; i++) {
      const s = evaluateGlide(glide, goal, (duration * i) / 100, createOrbit());
      const dolly = (s.logDistance - glide.from.logDistance) / (goal.logDistance - glide.from.logDistance);
      const lens = (s.fov - glide.from.fov) / (goal.fov - glide.from.fov);
      expect(lens).toBeLessThanOrEqual(dolly + 1e-9);
    }
  });

  it('converts to and from orbit form without drift', () => {
    const back = fromOrbit(orbit(screen), createCameraState(poseFor('presentation', 1)));
    expect(back.position.distanceTo(screen.position)).toBeLessThan(1e-12);
    expect(back.target.distanceTo(screen.target)).toBeLessThan(1e-12);
  });

  it('carries momentum only briefly', () => {
    expect(carryFactor(0, 0.6)).toBe(0);
    expect(carryFactor(0.6, 0.6)).toBe(0);
    expect(carryFactor(2, 0.6)).toBe(0);
    expect(carryFactor(1e-6, 0.6) / 1e-6).toBeCloseTo(1, 4);
  });
});

describe('room spring', () => {
  it('reaches the same place at 60 Hz and 120 Hz and never overshoots', () => {
    const goal = toOrbit(createCameraState(poseFor('presentation', 1.6)), createOrbit());
    const start = toOrbit(createCameraState(poseFor('chairPass', 1.6)), createOrbit());
    const run = (hz: number, seconds: number): OrbitState => {
      const s = toOrbit(createCameraState(poseFor('chairPass', 1.6)), createOrbit());
      const v = createOrbitVelocity();
      const spring = { omega: 2 / EXPLORE.smoothTime, zeta: 1 };
      const gap0 = s.target.distanceTo(goal.target);
      for (let i = 0; i < seconds * hz; i++) {
        stepOrbitSpring(spring, s, v, goal, 1 / hz);
        // Critically damped from rest: the gap only ever shrinks.
        expect(s.target.distanceTo(goal.target)).toBeLessThanOrEqual(gap0 + 1e-12);
      }
      return s;
    };
    const a = run(60, 1.5);
    const b = run(120, 1.5);
    expect(a.target.distanceTo(b.target)).toBeLessThan(1e-9);
    expect(Math.abs(a.logDistance - b.logDistance)).toBeLessThan(1e-9);
    expect(Math.abs(a.rotation.dot(b.rotation))).toBeCloseTo(1, 9);
    expect(a.target.distanceTo(goal.target)).toBeLessThan(start.target.distanceTo(goal.target));
  });
});

describe('pointer parallax', () => {
  it('is still in the middle and eases in towards the edges', () => {
    const shape = (x: number) => shapeParallax(x, EXPLORE.deadZone, EXPLORE.responsePower);
    expect(shape(0)).toBe(0);
    expect(shape(EXPLORE.deadZone)).toBe(0);
    expect(shape(1)).toBe(1);
    expect(shape(-1)).toBe(-1);
    expect(shape(EXPLORE.deadZone + 1e-4)).toBeLessThan(1e-4);
    let previous = 0;
    for (let i = 0; i <= 100; i++) {
      const value = shape(i / 100);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });
});
