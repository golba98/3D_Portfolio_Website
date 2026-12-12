import { describe, expect, it } from 'vitest';
import { SPRING, WINDOW_MOTION } from '../../src/config/motion';
import {
  fitInside,
  flightKeyframes,
  frameTransform,
  layoutBox,
  planFlight,
  sampleFlight,
  type Box,
  type Look,
} from '../../src/components/desktop/windowMotion';

const size = { width: 1440, height: 968 };
const normal: Box = { x: 300, y: 132, width: 720, height: 560 };
const look = (box: Box, radius = 15, opacity = 1): Look => ({ box, radius, opacity });
const STILL: [number, number, number, number, number] = [0, 0, 0, 0, 0];
const spring = { kind: 'spring', shape: SPRING.window } as const;

/** Parses `translate(Xpx, Ypx) scale(SX, SY)`. */
function parse(transform: string) {
  const [x, y, sx, sy] = transform.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  return { x: x!, y: y!, sx: sx!, sy: sy! };
}

describe('window layout', () => {
  it('places each mode in the workspace like the CSS does', () => {
    expect(layoutBox('maximized', normal, size)).toEqual({ x: 0, y: 0, ...size });
    expect(layoutBox('tiled-left', normal, size)).toEqual({ x: 0, y: 0, width: 720, height: 968 });
    expect(layoutBox('tiled-right', normal, size)).toEqual({ x: 720, y: 0, width: 720, height: 968 });
    expect(layoutBox('fullscreen', normal, size)).toEqual({ x: 0, y: -32, width: 1440, height: 1000 });
    expect(layoutBox('normal', normal, size)).toEqual(normal);
  });

  it('fits a window evenly inside a slot, centred', () => {
    const slot = { x: 100, y: 50, width: 200, height: 200 };
    const box = fitInside(normal, slot);
    expect(box.width / box.height).toBeCloseTo(normal.width / normal.height, 9);
    expect(box.width).toBeCloseTo(200, 9);
    expect(box.y + box.height / 2).toBeCloseTo(150, 9);
  });
});

describe('window flights', () => {
  const maximised = layoutBox('maximized', normal, size);

  it('maximise starts where the window was and lands exactly on its new box', () => {
    const flight = planFlight(look(normal), STILL, look(maximised, 0), spring);
    expect(sampleFlight(flight, 0).look.box).toEqual(normal);
    const end = sampleFlight(flight, flight.duration);
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(end.look.box[key] - maximised[key])).toBeLessThan(WINDOW_MOTION.restDistance);
    }
    const frames = flightKeyframes(flight, maximised, 0);
    const first = parse(String(frames.frame[0]!.transform));
    expect(first.sx).toBeCloseTo(normal.width / maximised.width, 4);
    expect(first.x).toBeCloseTo(normal.x, 2);
    const last = parse(String(frames.frame.at(-1)!.transform));
    expect(last.sx).toBeCloseTo(1, 3);
    expect(last.x).toBeCloseTo(0, 1);
  });

  it('only ever moves forwards: no stop and start on the way', () => {
    const flight = planFlight(look(normal), STILL, look(maximised, 0), spring);
    let previous = 0;
    for (let t = 0; t <= flight.duration; t += 1 / 240) {
      const width = sampleFlight(flight, t).look.box.width;
      expect(width).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = width;
    }
  });

  it('zooms the contents evenly while the frame stretches', () => {
    const flight = planFlight(look(normal), STILL, look(maximised, 0), spring);
    const frames = flightKeyframes(flight, maximised, 0);
    expect(frames.content).not.toBeNull();
    frames.frame.forEach((frame, i) => {
      const m = parse(String(frame.transform));
      const ratio = Number(String(frames.content![i]!.transform).match(/scale\(1, ([\d.e-]+)\)/)![1]);
      // Frame scale times counter-scale is the same on both axes.
      expect(m.sy * ratio).toBeCloseTo(m.sx, 4);
    });
  });

  it('draws the corner radius it should at every frame, despite the stretch', () => {
    const flight = planFlight(look(normal, 15), STILL, look(maximised, 0), spring);
    const frames = flightKeyframes(flight, maximised, 0);
    expect(frames.surface).not.toBeNull();
    const m = parse(String(frames.frame[0]!.transform));
    const [rx, ry] = String(frames.surface![0]!.borderRadius)
      .match(/[\d.]+/g)!
      .map(Number);
    expect(rx! * m.sx).toBeCloseTo(15, 2);
    expect(ry! * m.sy).toBeCloseTo(15, 2);
  });

  it('flies to a dock icon evenly, with no counter-scale or radius work', () => {
    const icon = fitInside(normal, { x: 600, y: 900, width: 56, height: 56 });
    const flight = planFlight(look(normal), STILL, look(icon, 15 * (icon.width / normal.width), 0), spring);
    const frames = flightKeyframes(flight, normal, 15);
    expect(frames.content).toBeNull();
    expect(frames.surface).toBeNull();
  });

  it('carries the speed of a move it interrupts', () => {
    const first = planFlight(look(normal), STILL, look(maximised, 0), spring);
    const midway = sampleFlight(first, 0.12);
    const second = planFlight(midway.look, midway.velocity, look(normal, 15), spring);
    const start = sampleFlight(second, 0);
    expect(start.look.box).toEqual(midway.look.box);
    // Speed just after the hand-over is the interrupted move's, still heading out.
    const after = sampleFlight(second, 1e-6).velocity;
    expect(midway.velocity[2]).toBeGreaterThan(1000);
    after.forEach((v, i) => expect(Math.abs(v - midway.velocity[i]!)).toBeLessThan(1));
  });

  it('staggers only windows that are standing still', () => {
    const slot = { kind: 'spring', shape: SPRING.overview, delay: 0.08 } as const;
    const atRest = planFlight(look(normal), STILL, look(maximised), slot);
    expect(atRest.delay).toBe(0.08);
    const moving = planFlight(look(normal), [0, 0, 400, 0, 0], look(maximised), slot);
    expect(moving.delay).toBe(0);
  });

  it('fades in early when opening and out late when minimising', () => {
    const { visualDuration } = SPRING.window;
    const open = planFlight(look(normal, 15, 0), STILL, look(normal), {
      ...spring,
      fade: { delay: 0, duration: visualDuration * WINDOW_MOTION.fadeIn, ease: [0.22, 1, 0.36, 1] },
    });
    expect(sampleFlight(open, visualDuration * WINDOW_MOTION.fadeIn).look.opacity).toBe(1);
    const [from, to] = WINDOW_MOTION.fadeOut;
    const minimise = planFlight(look(normal), STILL, look(normal, 15, 0), {
      ...spring,
      fade: { delay: visualDuration * from, duration: visualDuration * (to - from), ease: [0.32, 0, 0.67, 0] },
    });
    expect(sampleFlight(minimise, visualDuration * from).look.opacity).toBe(1);
    expect(sampleFlight(minimise, visualDuration * to).look.opacity).toBe(0);
  });

  it('animates only what changes: a fade in place has no transform, a move no opacity', () => {
    const fade = { kind: 'tween', duration: 0.12, ease: [0.22, 1, 0.36, 1] } as const;
    const fading = flightKeyframes(planFlight(look(normal), STILL, look(normal, 15, 0), fade), normal, 15);
    expect(fading.frame.every((key) => key.transform === undefined && key.opacity !== undefined)).toBe(true);
    const moving = flightKeyframes(planFlight(look(normal), STILL, look(maximised, 0), spring), maximised, 0);
    expect(moving.frame.every((key) => key.opacity === undefined && key.transform !== undefined)).toBe(true);
  });

  it('transforms relative to the layout box', () => {
    const m = frameTransform(maximised, normal);
    expect(m).toEqual({ x: 300, y: 132, sx: 0.5, sy: 560 / 968 });
  });
});
