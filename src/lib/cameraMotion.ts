import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { INTRO_CHAIR, INTRO_PATH, type CameraPose } from '../config/cameraPoses';
import { poseFor, type CameraState } from './cameraMath';
import { clamp, easeInOutCubic, lerp } from './math';
import { stepSpring, type Spring } from './spring';

/** Shares of a move spent speeding up and slowing down; the rest cruises. */
export interface GlideEase {
  accel: number;
  decel: number;
}

function glideParts({ accel, decel }: GlideEase): { a: number; d: number; peak: number } {
  let a = Math.max(accel, 1e-6);
  let d = Math.max(decel, 1e-6);
  if (a + d > 1) {
    const k = 1 / (a + d);
    a *= k;
    d *= k;
  }
  return { a, d, peak: 1 / (1 - (a + d) / 2) };
}

/**
 * 0 → 1 from rest to rest: speed rises on a sine ramp, cruises, and falls on
 * a longer sine ramp. Peak speed stays low for a given duration.
 */
export function easeGlide(t: number, ease: GlideEase): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const { a, d, peak } = glideParts(ease);
  if (t < a) return peak * (t / 2 - (a / (2 * Math.PI)) * Math.sin((Math.PI * t) / a));
  const cruiseEnd = 1 - d;
  if (t <= cruiseEnd) return peak * (t - a / 2);
  const tail = t - cruiseEnd;
  return peak * (cruiseEnd - a / 2 + tail / 2 + (d / (2 * Math.PI)) * Math.sin((Math.PI * tail) / d));
}

/** d/dt of easeGlide. */
export function easeGlideSlope(t: number, ease: GlideEase): number {
  if (t <= 0 || t >= 1) return 0;
  const { a, d, peak } = glideParts(ease);
  if (t < a) return (peak * (1 - Math.cos((Math.PI * t) / a))) / 2;
  if (t <= 1 - d) return peak;
  return (peak * (1 + Math.cos((Math.PI * (t - (1 - d))) / d))) / 2;
}

/** easeGlide confined to [start, end] of the move. */
export function easeWindow(t: number, start: number, end: number, ease: GlideEase): number {
  return easeGlide(clamp((t - start) / Math.max(end - start, 1e-6), 0, 1), ease);
}

/* ---------------------------------------------------------------- path */

const distance3 = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));

/**
 * Knots (0 … 1) for a chordal Catmull–Rom through the poses: each leg gets a
 * share of the path in proportion to how far the camera and its aim travel.
 */
export function pathKnots(keys: readonly CameraPose[]): number[] {
  const knots = [0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    knots.push(knots[i - 1]! + Math.max(distance3(a.position, b.position) + distance3(a.target, b.target), 1e-4));
  }
  const total = knots[knots.length - 1]!;
  return knots.map((k) => k / total);
}

function barryGoldman(p: readonly number[], t: readonly number[], u: number): number {
  const [p0, p1, p2, p3] = p as [number, number, number, number];
  const [t0, t1, t2, t3] = t as [number, number, number, number];
  const a1 = ((t1 - u) * p0 + (u - t0) * p1) / (t1 - t0);
  const a2 = ((t2 - u) * p1 + (u - t1) * p2) / (t2 - t1);
  const a3 = ((t3 - u) * p2 + (u - t2) * p3) / (t3 - t2);
  const b1 = ((t2 - u) * a1 + (u - t0) * a2) / (t2 - t0);
  const b2 = ((t3 - u) * a2 + (u - t1) * a3) / (t3 - t1);
  return ((t2 - u) * b1 + (u - t1) * b2) / (t2 - t1);
}

/** Channel values of key i, with mirrored phantom keys past both ends. */
function channel(values: readonly number[], i: number): number {
  const n = values.length;
  if (i < 0) return 2 * values[0]! - values[1]!;
  if (i >= n) return 2 * values[n - 1]! - values[n - 2]!;
  return values[i]!;
}

function knotAt(knots: readonly number[], i: number): number {
  const n = knots.length;
  if (i < 0) return -(knots[1]! - knots[0]!);
  if (i >= n) return knots[n - 1]! + (knots[n - 1]! - knots[n - 2]!);
  return knots[i]!;
}

/**
 * One continuous camera path through the poses (position, aim and lens all
 * share the knots, so the whole move is C1). `u` runs 0 … 1.
 */
export function evaluatePath(keys: readonly CameraPose[], u: number, out: CameraState): CameraState {
  const knots = pathKnots(keys);
  const t = clamp(u, 0, 1);
  let i = 0;
  while (i < keys.length - 2 && t > knots[i + 1]!) i++;
  const ts = [knotAt(knots, i - 1), knotAt(knots, i), knotAt(knots, i + 1), knotAt(knots, i + 2)];
  const sample = (pick: (pose: CameraPose) => number): number => {
    const values = keys.map(pick);
    return barryGoldman(
      [channel(values, i - 1), channel(values, i), channel(values, i + 1), channel(values, i + 2)],
      ts,
      t,
    );
  };
  out.position.set(
    sample((k) => k.position[0]),
    sample((k) => k.position[1]),
    sample((k) => k.position[2]),
  );
  out.target.set(
    sample((k) => k.target[0]),
    sample((k) => k.target[1]),
    sample((k) => k.target[2]),
  );
  out.fov = sample((k) => k.fov);
  out.up.set(0, 1, 0);
  return out;
}

const viewA = new Vector3();
const viewB = new Vector3();

/**
 * How much the picture changes between two nearby poses, in metres at the
 * viewing distance: the camera's travel, its turn and its change of lens.
 * Moving the aim towards or away from the camera changes nothing on screen.
 */
export function visualStep(a: CameraState, b: CameraState): number {
  viewA.subVectors(a.target, a.position);
  viewB.subVectors(b.target, b.position);
  const distance = (viewA.length() + viewB.length()) / 2;
  return (
    a.position.distanceTo(b.position) +
    distance * viewA.angleTo(viewB) +
    (distance * Math.abs(MathUtils.degToRad(b.fov - a.fov))) / 2
  );
}

/**
 * A pose path timed by what the eye sees (see visualStep), so an ease on
 * time is the same ease on screen, with no slowdown where the path turns.
 */
export class PosePath {
  readonly keys: readonly CameraPose[];
  readonly knots: readonly number[];
  private readonly params: Float64Array;
  private readonly travelled: Float64Array;
  /** du/d(share) at each sample, for a smooth (C1) inverse. */
  private readonly slopes: Float64Array;

  constructor(keys: readonly CameraPose[], samples = 256) {
    this.keys = keys;
    this.knots = pathKnots(keys);
    this.params = new Float64Array(samples + 1);
    this.travelled = new Float64Array(samples + 1);
    this.slopes = new Float64Array(samples + 1);
    const a = { position: new Vector3(), target: new Vector3(), fov: 0, up: new Vector3() };
    const b = { position: new Vector3(), target: new Vector3(), fov: 0, up: new Vector3() };
    evaluatePath(keys, 0, a);
    for (let i = 1; i <= samples; i++) {
      const u = i / samples;
      evaluatePath(keys, u, b);
      this.params[i] = u;
      this.travelled[i] = this.travelled[i - 1]! + visualStep(a, b);
      a.position.copy(b.position);
      a.target.copy(b.target);
      a.fov = b.fov;
    }
    const total = this.travelled[samples]! || 1;
    for (let i = 0; i <= samples; i++) this.travelled[i] = this.travelled[i]! / total;
    for (let i = 0; i <= samples; i++) {
      const lo = Math.max(i - 1, 0);
      const hi = Math.min(i + 1, samples);
      const ds = this.travelled[hi]! - this.travelled[lo]!;
      this.slopes[i] = ds > 0 ? (this.params[hi]! - this.params[lo]!) / ds : 0;
    }
  }

  /** The path parameter `share` (0 … 1) of the way along. */
  paramAt(share: number): number {
    const s = clamp(share, 0, 1);
    let lo = 0;
    let hi = this.travelled.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.travelled[mid]! < s) lo = mid;
      else hi = mid;
    }
    const s0 = this.travelled[lo]!;
    const h = this.travelled[hi]! - s0;
    if (h <= 0) return this.params[lo]!;
    // Cubic Hermite through the samples, so the speed along the path has no steps.
    const k = (s - s0) / h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (
      (2 * k3 - 3 * k2 + 1) * this.params[lo]! +
      (k3 - 2 * k2 + k) * h * this.slopes[lo]! +
      (-2 * k3 + 3 * k2) * this.params[hi]! +
      (k3 - k2) * h * this.slopes[hi]!
    );
  }

  evaluate(u: number, out: CameraState): CameraState {
    return evaluatePath(this.keys, u, out);
  }
}

let introCache: { aspect: number; finish: CameraPose; path: PosePath } | null = null;

const samePose = (a: CameraPose, b: CameraPose): boolean =>
  a.fov === b.fov && a.position.every((v, i) => v === b.position[i]) && a.target.every((v, i) => v === b.target[i]);

/**
 * The intro's path for this aspect ratio, ending on `finish` (the room view it
 * hands over to). Cached; rebuilt only when either changes.
 */
export function introPath(aspect: number, finish: CameraPose): PosePath {
  if (!introCache || introCache.aspect !== aspect || !samePose(introCache.finish, finish)) {
    const keys = [...INTRO_PATH.poses.map((name) => poseFor(name, aspect)), finish];
    introCache = { aspect, finish, path: new PosePath(keys) };
  }
  return introCache.path;
}

/** How far the chair is pulled out (0 … 1) at intro path parameter `u`. */
export function introChairPull(u: number, knots: readonly number[]): number {
  const at = (leg: number, share: number): number => lerp(knots[leg] ?? 0, knots[leg + 1] ?? 1, share);
  const ramp = (from: number, to: number): number =>
    easeInOutCubic(clamp((u - from) / Math.max(to - from, 1e-6), 0, 1));
  const out = ramp(at(0, INTRO_CHAIR.out[0]), at(0, INTRO_CHAIR.out[1]));
  const back = ramp(at(1, INTRO_CHAIR.back[0]), at(2, INTRO_CHAIR.back[1]));
  return out * (1 - back);
}

/* --------------------------------------------------------------- orbit */

/**
 * A camera as what it looks at, which way it faces, how far back it is (log
 * metres) and its lens. Moving in this form makes the position arc around
 * the subject instead of cutting straight across.
 */
export interface OrbitState {
  target: Vector3;
  rotation: Quaternion;
  logDistance: number;
  fov: number;
}

/** Rates of change of an OrbitState; `angular` is a world-space rotation rate (rad/s). */
export interface OrbitVelocity {
  target: Vector3;
  angular: Vector3;
  logDistance: number;
  fov: number;
}

export const createOrbit = (): OrbitState => ({
  target: new Vector3(),
  rotation: new Quaternion(),
  logDistance: 0,
  fov: 50,
});

export const createOrbitVelocity = (): OrbitVelocity => ({
  target: new Vector3(),
  angular: new Vector3(),
  logDistance: 0,
  fov: 0,
});

export function copyOrbit(from: OrbitState, out: OrbitState): OrbitState {
  out.target.copy(from.target);
  out.rotation.copy(from.rotation);
  out.logDistance = from.logDistance;
  out.fov = from.fov;
  return out;
}

export function copyOrbitVelocity(from: OrbitVelocity, out: OrbitVelocity): OrbitVelocity {
  out.target.copy(from.target);
  out.angular.copy(from.angular);
  out.logDistance = from.logDistance;
  out.fov = from.fov;
  return out;
}

export function zeroOrbitVelocity(out: OrbitVelocity): OrbitVelocity {
  out.target.set(0, 0, 0);
  out.angular.set(0, 0, 0);
  out.logDistance = 0;
  out.fov = 0;
  return out;
}

const lookMatrix = new Matrix4();
const forward = new Vector3();

export function toOrbit(state: CameraState, out: OrbitState): OrbitState {
  out.target.copy(state.target);
  out.logDistance = Math.log(Math.max(state.position.distanceTo(state.target), 1e-6));
  // The same basis Object3D.lookAt builds for a camera.
  out.rotation.setFromRotationMatrix(lookMatrix.lookAt(state.position, state.target, state.up));
  out.fov = state.fov;
  return out;
}

export function fromOrbit(orbit: OrbitState, out: CameraState): CameraState {
  forward.set(0, 0, -1).applyQuaternion(orbit.rotation);
  out.target.copy(orbit.target);
  out.position.copy(orbit.target).addScaledVector(forward, -Math.exp(orbit.logDistance));
  out.up.set(0, 1, 0).applyQuaternion(orbit.rotation);
  out.fov = orbit.fov;
  return out;
}

/** The rotation vector (axis × angle) of a unit quaternion, taking the short way round. */
export function rotationVector(q: Quaternion, out: Vector3): Vector3 {
  const sign = q.w < 0 ? -1 : 1;
  const x = q.x * sign;
  const y = q.y * sign;
  const z = q.z * sign;
  const s = Math.hypot(x, y, z);
  if (s < 1e-9) return out.set(2 * x, 2 * y, 2 * z);
  const angle = 2 * Math.atan2(s, q.w * sign);
  return out.set(x, y, z).multiplyScalar(angle / s);
}

export function quaternionFromRotationVector(v: Vector3, out: Quaternion): Quaternion {
  const angle = v.length();
  if (angle < 1e-9) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize();
  const s = Math.sin(angle / 2) / angle;
  return out.set(v.x * s, v.y * s, v.z * s, Math.cos(angle / 2));
}

const deltaRotation = new Quaternion();
const inverse = new Quaternion();

/** Velocity between two consecutive frames. */
export function orbitVelocity(previous: OrbitState, next: OrbitState, dt: number, out: OrbitVelocity): OrbitVelocity {
  if (dt <= 0) return zeroOrbitVelocity(out);
  out.target.subVectors(next.target, previous.target).divideScalar(dt);
  deltaRotation.multiplyQuaternions(next.rotation, inverse.copy(previous.rotation).invert());
  rotationVector(deltaRotation, out.angular).divideScalar(dt);
  out.logDistance = (next.logDistance - previous.logDistance) / dt;
  out.fov = (next.fov - previous.fov) / dt;
  return out;
}

/* --------------------------------------------------------------- glide */

export interface GlideShape extends GlideEase {
  /** The view finishes turning by this share of the move, so the end is a straight settle. */
  lookEnd: number;
  /** The lens changes over this window of the move, on its own ease. */
  lens: GlideEase & { start: number; end: number };
}

export interface Glide {
  from: OrbitState;
  /** How the camera was moving when the glide took over. */
  velocity: OrbitVelocity;
  duration: number;
  shape: GlideShape;
  /** The carried-over momentum fades within this many seconds. */
  carryTime: number;
}

/**
 * Displacement factor for carried momentum: s(0) = 0, s'(0) = 1 and it
 * returns to 0 with zero slope at `span`, so the hand-over is smooth both ways.
 */
export function carryFactor(elapsed: number, span: number): number {
  if (span <= 0) return 0;
  const x = clamp(elapsed / span, 0, 1);
  return span * x * (1 - x) * (1 - x);
}

const turn = new Quaternion();
const carriedTurn = new Vector3();

/**
 * Where a glide is after `elapsed` seconds, heading for `to` (re-evaluated
 * every frame so it follows window resizes). Lands exactly on `to`.
 */
export function evaluateGlide(glide: Glide, to: OrbitState, elapsed: number, out: OrbitState): OrbitState {
  const { from, velocity, duration, shape } = glide;
  const t = clamp(elapsed / Math.max(duration, 1e-6), 0, 1);
  const move = easeGlide(t, shape);
  const look = easeGlide(clamp(t / Math.max(shape.lookEnd, 1e-6), 0, 1), shape);
  const lens = easeWindow(t, shape.lens.start, shape.lens.end, shape.lens);
  const carry = carryFactor(elapsed, Math.min(duration, glide.carryTime));

  out.target.lerpVectors(from.target, to.target, move).addScaledVector(velocity.target, carry);
  out.logDistance = lerp(from.logDistance, to.logDistance, move) + velocity.logDistance * carry;
  out.fov = lerp(from.fov, to.fov, lens) + velocity.fov * carry;
  out.rotation.slerpQuaternions(from.rotation, to.rotation, look);
  if (carry !== 0) {
    quaternionFromRotationVector(carriedTurn.copy(velocity.angular).multiplyScalar(carry), turn);
    out.rotation.premultiply(turn);
  }
  return out;
}

/* -------------------------------------------------------------- spring */

const error = new Vector3();
const offset = new Quaternion();

/**
 * One step of a spring in orbit form, from `state` (moving at `velocity`)
 * towards `goal`. Both are updated in place.
 */
export function stepOrbitSpring(
  spring: Spring,
  state: OrbitState,
  velocity: OrbitVelocity,
  goal: OrbitState,
  dt: number,
): void {
  for (const axis of ['x', 'y', 'z'] as const) {
    const [x, v] = stepSpring(spring, state.target[axis], velocity.target[axis], goal.target[axis], dt);
    state.target[axis] = x;
    velocity.target[axis] = v;
  }
  [state.logDistance, velocity.logDistance] = stepSpring(
    spring,
    state.logDistance,
    velocity.logDistance,
    goal.logDistance,
    dt,
  );
  [state.fov, velocity.fov] = stepSpring(spring, state.fov, velocity.fov, goal.fov, dt);

  // Spring the rotation that takes the goal's facing to the camera's back towards none.
  rotationVector(offset.multiplyQuaternions(state.rotation, inverse.copy(goal.rotation).invert()), error);
  for (const axis of ['x', 'y', 'z'] as const) {
    const [x, v] = stepSpring(spring, error[axis], velocity.angular[axis], 0, dt);
    error[axis] = x;
    velocity.angular[axis] = v;
  }
  state.rotation.multiplyQuaternions(quaternionFromRotationVector(error, offset), goal.rotation);
}

/* ------------------------------------------------------------- measure */

/** Roughly how far apart two camera states look on screen, in CSS pixels. */
export function screenGap(a: OrbitState, b: OrbitState, viewportHeight: number): number {
  const fov = MathUtils.degToRad(Math.max(a.fov, 1));
  const perMetre = viewportHeight / (2 * Math.exp(a.logDistance) * Math.tan(fov / 2));
  offset.multiplyQuaternions(a.rotation, inverse.copy(b.rotation).invert());
  const angle = rotationVector(offset, error).length();
  return (
    a.target.distanceTo(b.target) * perMetre +
    (viewportHeight / 2) * Math.abs(a.logDistance - b.logDistance) +
    (viewportHeight / fov) * angle +
    (viewportHeight / 2) * (Math.abs(a.fov - b.fov) / Math.max(a.fov, 1))
  );
}

/** Roughly how fast a camera is moving on screen, in CSS pixels per second. */
export function screenSpeed(state: OrbitState, velocity: OrbitVelocity, viewportHeight: number): number {
  const fov = MathUtils.degToRad(Math.max(state.fov, 1));
  const perMetre = viewportHeight / (2 * Math.exp(state.logDistance) * Math.tan(fov / 2));
  return (
    velocity.target.length() * perMetre +
    (viewportHeight / 2) * Math.abs(velocity.logDistance) +
    (viewportHeight / fov) * velocity.angular.length() +
    (viewportHeight / 2) * (Math.abs(velocity.fov) / Math.max(state.fov, 1))
  );
}

/* ------------------------------------------------------ pointer & sway */

/** Pointer offset (-1 … 1) with a still centre and a soft rise towards the edges. */
export function shapeParallax(x: number, deadZone: number, power: number): number {
  const magnitude = Math.abs(x);
  if (magnitude <= deadZone) return 0;
  return Math.sign(x) * Math.min(1, (magnitude - deadZone) / (1 - deadZone)) ** power;
}

export interface SwayShape {
  /** Peak yaw and pitch, degrees. */
  yaw: number;
  pitch: number;
  /** Two periods per axis, seconds; unrelated so the drift never visibly repeats. */
  yawPeriods: readonly [number, number];
  pitchPeriods: readonly [number, number];
}

/** A slow, faint drift as a pure function of time (seconds), in degrees. */
export function swayAngles(time: number, shape: SwayShape): { yaw: number; pitch: number } {
  const wave = (periods: readonly [number, number], phase: number): number =>
    0.65 * Math.sin((2 * Math.PI * time) / periods[0] + phase) + 0.35 * Math.sin((2 * Math.PI * time) / periods[1]);
  return { yaw: shape.yaw * wave(shape.yawPeriods, 0), pitch: shape.pitch * wave(shape.pitchPeriods, 1.3) };
}

const swayOffset = new Vector3();
const swayAxis = new Vector3();

/** Orbits a camera around what it looks at by small angles (degrees). */
export function orbitBy(state: CameraState, yawDeg: number, pitchDeg: number): void {
  swayOffset.subVectors(state.position, state.target);
  swayOffset.applyAxisAngle(state.up, MathUtils.degToRad(yawDeg));
  swayAxis.crossVectors(state.up, swayOffset).normalize();
  swayOffset.applyAxisAngle(swayAxis, MathUtils.degToRad(pitchDeg));
  state.position.addVectors(state.target, swayOffset);
}

/* ------------------------------------------------------------- scalars */

/** A spring-driven scalar that can be handed a new goal at any moment. */
export interface ScalarMotion {
  value: number;
  velocity: number;
}

/** Steps `motion` towards `goal`; returns true while it is still visibly moving. */
export function stepScalar(spring: Spring, motion: ScalarMotion, goal: number, dt: number, epsilon: number): boolean {
  [motion.value, motion.velocity] = stepSpring(spring, motion.value, motion.velocity, goal, dt);
  if (Math.abs(motion.value - goal) < epsilon && Math.abs(motion.velocity) < epsilon * 10) {
    motion.value = goal;
    motion.velocity = 0;
    return false;
  }
  return true;
}

/** A level that fades to a new value over time on a smoothstep, from wherever it is. */
export class FadeEnvelope {
  private from = 0;
  private to = 0;
  private start = 0;
  private duration = 0;

  level(now: number): number {
    if (this.duration <= 0) return this.to;
    const k = clamp((now - this.start) / this.duration, 0, 1);
    return lerp(this.from, this.to, k * k * (3 - 2 * k));
  }

  get target(): number {
    return this.to;
  }

  fadeTo(to: number, now: number, duration: number): void {
    if (to === this.to) return;
    this.from = this.level(now);
    this.to = to;
    this.start = now;
    this.duration = duration;
  }
}
