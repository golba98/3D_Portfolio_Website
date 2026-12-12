import type { CSSProperties } from 'react';
import { EASE, SPRING, WINDOW_MOTION, type Bezier, type SpringShape } from '../../config/motion';
import { clamp, cubicBezier, lerp } from '../../lib/math';
import { springFromVisual, stepSpring, type Spring } from '../../lib/spring';
import { WORKSPACE_INSETS } from '../../store/windows';
import type { AppId } from '../../types/apps';
import type { Bounds, WindowMode } from '../../types/windows';

/*
  Windows move by transform only. A window is laid out once, at its new size,
  and then drawn from where it was to where it now is (FLIP): the frame scales
  to the moving box, the contents counter-scale so they zoom evenly instead of
  stretching, and the clip's corner radius is corrected for the scale. Moves
  are spring keyframes played by the compositor, and a move that interrupts
  another starts from where the window is drawn, at the speed it had.
*/

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** How a window is drawn at one moment: its frame (workspace pixels), corner radius and opacity. */
export interface Look {
  box: Box;
  radius: number;
  opacity: number;
}

export type LaidOutMode = Exclude<WindowMode, 'minimized'>;

/** Where a window in `mode` is laid out (CSS, relative to the workspace). */
export function layoutStyle(mode: LaidOutMode, bounds: Bounds): CSSProperties {
  switch (mode) {
    case 'maximized':
      return { left: 0, top: 0, width: '100%', height: '100%' };
    case 'tiled-left':
      return { left: 0, top: 0, width: '50%', height: '100%' };
    case 'tiled-right':
      return { left: '50%', top: 0, width: '50%', height: '100%' };
    case 'fullscreen':
      return {
        left: 0,
        top: 'calc(-1 * var(--topbar-height))',
        width: '100%',
        height: 'calc(100% + var(--topbar-height))',
      };
    default:
      return { left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height };
  }
}

/** The same box as layoutStyle, in pixels, for a workspace of `size`. */
export function layoutBox(mode: LaidOutMode, bounds: Bounds, size: Size): Box {
  switch (mode) {
    case 'maximized':
      return { x: 0, y: 0, width: size.width, height: size.height };
    case 'tiled-left':
      return { x: 0, y: 0, width: size.width / 2, height: size.height };
    case 'tiled-right':
      return { x: size.width / 2, y: 0, width: size.width / 2, height: size.height };
    case 'fullscreen':
      return { x: 0, y: -WORKSPACE_INSETS.top, width: size.width, height: size.height + WORKSPACE_INSETS.top };
    default:
      return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
  }
}

/** `box` scaled evenly to fit inside `into`, centred there. */
export function fitInside(box: Box, into: Box): Box {
  const s = Math.min(into.width / box.width, into.height / box.height);
  const width = box.width * s;
  const height = box.height * s;
  return { x: into.x + (into.width - width) / 2, y: into.y + (into.height - height) / 2, width, height };
}

/** `box` scaled by `s` about its centre. */
export function scaleAbout(box: Box, s: number): Box {
  const width = box.width * s;
  const height = box.height * s;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

export interface FrameTransform {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

/** The transform (origin top-left) that draws a window laid out at `layout` over `box` instead. */
export function frameTransform(layout: Box, box: Box): FrameTransform {
  return {
    x: box.x - layout.x,
    y: box.y - layout.y,
    sx: box.width / Math.max(layout.width, 1e-6),
    sy: box.height / Math.max(layout.height, 1e-6),
  };
}

const isIdentity = (m: FrameTransform): boolean =>
  Math.abs(m.x) < 0.01 && Math.abs(m.y) < 0.01 && Math.abs(m.sx - 1) < 1e-4 && Math.abs(m.sy - 1) < 1e-4;

const round = (value: number, places = 4): number => Number(value.toFixed(places));

export const transformCss = (m: FrameTransform): string =>
  `translate(${round(m.x, 3)}px, ${round(m.y, 3)}px) scale(${round(m.sx, 5)}, ${round(m.sy, 5)})`;

/** The contents' counter-scale: with it they zoom evenly, fitted to the frame's width. */
export const contentRatio = (m: FrameTransform): number => m.sx / m.sy;

/** The clip radius, in the frame's scaled pixels, that draws as `radius` on screen. */
export const radiusCss = (radius: number, m: FrameTransform): string =>
  `${round(radius / m.sx, 3)}px / ${round(radius / m.sy, 3)}px`;

/** x, y, width, height, radius. */
type Channels = [number, number, number, number, number];
const STILL: Channels = [0, 0, 0, 0, 0];

const channels = (look: Look): Channels => [look.box.x, look.box.y, look.box.width, look.box.height, look.radius];

export type Curve =
  { kind: 'spring'; spring: Spring } | { kind: 'tween'; duration: number; ease: (t: number) => number };

/** An opacity tween inside a move; times are seconds from the move's start. */
export interface Fade {
  from: number;
  to: number;
  delay: number;
  duration: number;
  ease: (t: number) => number;
}

export interface Flight {
  curve: Curve;
  from: Channels;
  velocity: Channels;
  to: Channels;
  fade: Fade;
  /** Seconds before the box starts moving (a stagger). */
  delay: number;
  /** Seconds from the start, delay included, until everything has arrived. */
  duration: number;
}

function fadeAt(fade: Fade, t: number): number {
  if (fade.duration <= 0) return t >= fade.delay ? fade.to : fade.from;
  return lerp(fade.from, fade.to, fade.ease(clamp((t - fade.delay) / fade.duration, 0, 1)));
}

/** Where a flight draws the window `t` seconds after it starts, and how fast each channel is moving. */
export function sampleFlight(flight: Flight, t: number): { look: Look; velocity: Channels } {
  const local = t - flight.delay;
  const { curve } = flight;
  const value = [...flight.from] as Channels;
  const velocity = [...STILL] as Channels;
  if (local > 0) {
    flight.from.forEach((from, i) => {
      const to = flight.to[i] ?? from;
      if (curve.kind === 'spring') {
        [value[i], velocity[i]] = stepSpring(curve.spring, from, flight.velocity[i] ?? 0, to, local);
        return;
      }
      const p = clamp(local / curve.duration, 0, 1);
      const ahead = clamp(p + 1e-3, 0, 1);
      value[i] = lerp(from, to, curve.ease(p));
      velocity[i] = p >= 1 ? 0 : ((to - from) * (curve.ease(ahead) - curve.ease(p))) / ((ahead - p) * curve.duration);
    });
  }
  const [x, y, width, height, radius] = value;
  return { look: { box: { x, y, width, height }, radius, opacity: fadeAt(flight.fade, t) }, velocity };
}

const moving = (velocity: Channels): boolean => velocity.some((v) => Math.abs(v) > WINDOW_MOTION.restSpeed);

/** How long a spring takes to bring every channel to rest. */
function springArrival(spring: Spring, from: Channels, velocity: Channels, to: Channels): number {
  const step = WINDOW_MOTION.frame;
  for (let t = step; t < 3; t += step) {
    const settled = from.every((start, i) => {
      const goal = to[i] ?? start;
      const [x, v] = stepSpring(spring, start, velocity[i] ?? 0, goal, t);
      return Math.abs(x - goal) < WINDOW_MOTION.restDistance && Math.abs(v) < WINDOW_MOTION.restSpeed;
    });
    if (settled) return t;
  }
  return 3;
}

/** A move that animates: a spring (carrying the window's speed) or a fixed tween. */
export type Flying =
  | { kind: 'spring'; shape: SpringShape; delay?: number; fade?: FadeShape }
  | { kind: 'tween'; duration: number; ease: Bezier; fade?: FadeShape };

export type Move = { kind: 'jump' } | Flying;

/** When and how opacity changes during a move (seconds from its start). */
export interface FadeShape {
  delay: number;
  duration: number;
  ease: Bezier;
}

/** Plans a move from `from` (moving at `velocity`) to `to`. */
export function planFlight(from: Look, velocity: Channels, to: Look, move: Flying): Flight {
  const start = channels(from);
  const end = channels(to);
  // A stagger would stop a window that's already moving; it only delays one at rest.
  const delay = move.kind === 'spring' && !moving(velocity) ? (move.delay ?? 0) : 0;
  const curve: Curve =
    move.kind === 'spring'
      ? { kind: 'spring', spring: springFromVisual(move.shape.visualDuration, move.shape.bounce) }
      : { kind: 'tween', duration: move.duration, ease: cubicBezier(...move.ease) };
  const fadeShape = move.fade ?? {
    delay: 0,
    duration: move.kind === 'spring' ? move.shape.visualDuration : move.duration,
    ease: EASE.out,
  };
  const fade: Fade = {
    from: from.opacity,
    to: to.opacity,
    delay: delay + fadeShape.delay,
    duration: fadeShape.duration,
    ease: cubicBezier(...fadeShape.ease),
  };
  const travel = curve.kind === 'spring' ? springArrival(curve.spring, start, velocity, end) : curve.duration;
  const fadeEnd = from.opacity === to.opacity ? 0 : fade.delay + fade.duration;
  return {
    curve,
    from: start,
    velocity: curve.kind === 'spring' ? velocity : STILL,
    to: end,
    fade,
    delay,
    duration: Math.max(delay + travel, fadeEnd),
  };
}

export interface FlightFrames {
  frame: Keyframe[];
  /** Only when the frame scales unevenly at some point. */
  content: Keyframe[] | null;
  /** Only when the drawn radius differs from the CSS one at some point. */
  surface: Keyframe[] | null;
}

/**
 * Keyframes for a flight, sampled every WINDOW_MOTION.frame seconds, for a
 * window laid out at `layout` with CSS corner radius `radius`.
 */
export function flightKeyframes(flight: Flight, layout: Box, radius: number): FlightFrames {
  const count = Math.max(1, Math.ceil(flight.duration / WINDOW_MOTION.frame));
  const frame: Keyframe[] = [];
  const content: Keyframe[] = [];
  const surface: Keyframe[] = [];
  const still = transformCss(frameTransform(layout, layout));
  let moved = false;
  let faded = false;
  let uneven = false;
  let reshaped = false;
  for (let i = 0; i <= count; i += 1) {
    const { look } = sampleFlight(flight, (i / count) * flight.duration);
    const m = frameTransform(layout, look.box);
    const transform = transformCss(m);
    const opacity = round(look.opacity, 4);
    frame.push({ transform, opacity });
    moved ||= transform !== still;
    faded ||= opacity !== frame[0]?.opacity;
    const ratio = contentRatio(m);
    content.push({ transform: `scale(1, ${round(ratio, 5)})` });
    uneven ||= Math.abs(ratio - 1) > 1e-3;
    surface.push({ borderRadius: radiusCss(look.radius, m) });
    reshaped ||= Math.abs(look.radius / m.sx - radius) > 0.05 || Math.abs(look.radius / m.sy - radius) > 0.05;
  }
  // A fade in place leaves the transform alone, and a move the opacity.
  if (!moved && faded) frame.forEach((key) => delete key.transform);
  if (moved && !faded) frame.forEach((key) => delete key.opacity);
  return { frame, content: uneven ? content : null, surface: reshaped ? surface : null };
}

/** The workspace a window is laid out in, as a viewport rectangle. */
export function workspaceRect(frame: HTMLElement): DOMRect {
  const parent = frame.offsetParent ?? frame.parentElement;
  return parent?.getBoundingClientRect() ?? new DOMRect(0, WORKSPACE_INSETS.top, innerWidth, innerHeight);
}

/** A viewport rectangle in workspace pixels. */
export const inWorkspace = (rect: DOMRect, workspace: DOMRect): Box => ({
  x: rect.left - workspace.left,
  y: rect.top - workspace.top,
  width: rect.width,
  height: rect.height,
});

/**
 * Where an app's dock icon rests, in workspace pixels: an intellihidden dock
 * is measured where it will slide back to.
 */
export function dockIconBox(appId: AppId, workspace: DOMRect): Box | null {
  const icon = document.querySelector<HTMLElement>(`[data-launch-app="${appId}"] img`);
  const rect = icon?.getBoundingClientRect();
  if (!icon || !rect?.width) return null;
  let slide = 0;
  const dock = icon.closest('nav');
  if (dock) {
    try {
      slide = new DOMMatrixReadOnly(getComputedStyle(dock).transform).m42;
    } catch {
      slide = 0;
    }
  }
  return inWorkspace(new DOMRect(rect.left, rect.top - slide, rect.width, rect.height), workspace);
}

/** Writes only real changes, so following a drag doesn't dirty styles that stay the same. */
function setStyle(element: HTMLElement, property: 'transform' | 'opacity' | 'borderRadius', value: string): void {
  if (element.style[property] !== value) element.style[property] = value;
}

function sameLook(a: Look, b: Look): boolean {
  const ca = channels(a);
  const cb = channels(b);
  return (
    a.opacity === b.opacity && ca.every((value, i) => Math.abs(value - (cb[i] ?? value)) < WINDOW_MOTION.restDistance)
  );
}

/** Moves one window's frame, contents and clip; see the comment at the top. */
export class WindowMotion {
  private layout: Box = { x: 0, y: 0, width: 1, height: 1 };
  private radius = 0;
  /** Where it's drawn when no flight runs; null means exactly at its layout box. */
  private resting: Look | null = null;
  private flight: { plan: Flight; animations: Animation[] } | null = null;
  /** The drawn state captured when the layout last changed, to start the next move from. */
  private carried: { look: Look; velocity: Channels } | null = null;
  private slot: Box | null = null;
  private searching = false;
  minimized = false;
  exiting = false;

  private readonly frame: HTMLElement;
  private readonly content: HTMLElement;
  private readonly surface: HTMLElement;

  constructor(frame: HTMLElement, content: HTMLElement, surface: HTMLElement) {
    this.frame = frame;
    this.content = content;
    this.surface = surface;
  }

  /** Its layout box, in workspace pixels. */
  get laidOut(): Box {
    return this.layout;
  }

  /** Mid-move (so a new move should carry on from where it's drawn). */
  get flying(): boolean {
    const flight = this.flight;
    return !!flight && Number(flight.animations[0]?.currentTime ?? 0) / 1000 < flight.plan.duration;
  }

  /** Where the window is drawn now and how fast it's moving. `before` is the old layout box, re-measured. */
  private current(before?: Box): { look: Look; velocity: Channels } {
    if (this.flight) {
      const time = Number(this.flight.animations[0]?.currentTime ?? 0) / 1000;
      if (time < this.flight.plan.duration) return sampleFlight(this.flight.plan, time);
    }
    if (this.resting) return { look: this.resting, velocity: STILL };
    return { look: { box: before ?? this.layout, radius: this.radius, opacity: 1 }, velocity: STILL };
  }

  /** The window has been laid out again; it keeps being drawn where it was until it's moved. */
  setLayout(layout: Box, radius: number, before: Box | null): void {
    this.carried = this.current(before ?? undefined);
    this.layout = layout;
    this.radius = radius;
  }

  /** Where it should be drawn when not minimised: its layout box, or its slot in Activities. */
  shown(): Look {
    if (!this.slot) return { box: this.layout, radius: this.radius, opacity: 1 };
    const box = fitInside(this.layout, this.slot);
    return { box, radius: this.radius * (box.width / this.layout.width), opacity: this.searching ? 0 : 1 };
  }

  /** Starts the next move from `look` (an icon it's restored from, say) instead of where it's drawn. */
  startFrom(look: Look): void {
    this.carried = { look, velocity: STILL };
  }

  to(target: Look, move: Move): void {
    const start = this.carried ?? this.current();
    this.carried = null;
    this.stop();
    this.resting = this.atLayout(target) ? null : target;
    this.paint(target);
    if (move.kind === 'jump' || typeof this.frame.animate !== 'function') return;
    if (!moving(start.velocity) && sameLook(start.look, target)) return;
    const plan = planFlight(start.look, start.velocity, target, move);
    if (plan.duration <= 0) return;
    const frames = flightKeyframes(plan, this.layout, this.radius);
    const timing: KeyframeAnimationOptions = { duration: plan.duration * 1000, easing: 'linear', fill: 'backwards' };
    const animations = [this.frame.animate(frames.frame, timing)];
    if (frames.content) animations.push(this.content.animate(frames.content, timing));
    if (frames.surface) animations.push(this.surface.animate(frames.surface, timing));
    const flight = { plan, animations };
    this.flight = flight;
    void animations[0]?.finished.then(
      () => {
        if (this.flight === flight) this.flight = null;
      },
      () => undefined,
    );
  }

  /** Into a slot in Activities (a viewport rectangle), or back out with null. */
  setSlot(rect: DOMRect | null, options: { delay?: number; instant?: boolean } = {}): void {
    if (!rect && !this.slot) return;
    this.slot = rect ? inWorkspace(rect, workspaceRect(this.frame)) : null;
    if (!rect) this.searching = false;
    if (this.minimized || this.exiting) return;
    this.to(
      this.shown(),
      options.instant ? { kind: 'jump' } : { kind: 'spring', shape: SPRING.overview, delay: options.delay },
    );
  }

  /** Activities is showing search results: windows fade out of their slots. */
  setSearching(searching: boolean, fade: FadeShape): void {
    if (this.searching === searching) return;
    this.searching = searching;
    if (this.minimized || this.exiting || !this.slot) return;
    this.to(this.shown(), { kind: 'spring', shape: SPRING.overview, fade });
  }

  /** Plays the close animation; resolves when it's done (or interrupted). */
  exit(move: Flying, scale: number): Promise<void> {
    this.exiting = true;
    const { look } = this.current();
    this.to({ box: scaleAbout(look.box, scale), radius: look.radius * scale, opacity: 0 }, move);
    return (
      this.flight?.animations[0]?.finished.then(
        () => undefined,
        () => undefined,
      ) ?? Promise.resolve()
    );
  }

  dispose(): void {
    this.stop();
  }

  private atLayout(look: Look): boolean {
    return (
      look.opacity >= 1 &&
      isIdentity(frameTransform(this.layout, look.box)) &&
      Math.abs(look.radius - this.radius) < 0.05
    );
  }

  private stop(): void {
    this.flight?.animations.forEach((animation) => animation.cancel());
    this.flight = null;
  }

  /** The look's styles, set directly: a flight only plays over them. */
  private paint(look: Look): void {
    const m = frameTransform(this.layout, look.box);
    setStyle(this.frame, 'transform', isIdentity(m) ? '' : transformCss(m));
    setStyle(this.frame, 'opacity', look.opacity >= 1 ? '' : String(round(look.opacity)));
    const ratio = contentRatio(m);
    setStyle(this.content, 'transform', Math.abs(ratio - 1) < 1e-3 ? '' : `scale(1, ${round(ratio, 5)})`);
    const even = Math.abs(look.radius / m.sx - this.radius) < 0.05 && Math.abs(look.radius / m.sy - this.radius) < 0.05;
    setStyle(this.surface, 'borderRadius', even ? '' : radiusCss(look.radius, m));
  }
}

/** Every mounted window's mover, for Activities to send windows to their slots. */
export const windowMotions = new Map<AppId, WindowMotion>();
