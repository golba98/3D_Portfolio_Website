import { beforeEach, describe, expect, it } from 'vitest';
import { TOUCH_LOOK } from '../../src/config/cameraPoses';
import {
  look,
  panRange,
  releaseLook,
  resetLook,
  rubberBand,
  stepLook,
  unRubberBand,
  useLookStops,
  type LookStops,
} from '../../src/lib/touchLook';

const stops: LookStops = { pc: -0.6, phone: -0.1, monitor: 0, board: 0.9 };
const range = panRange(stops);

/** Runs the look physics until it rests; returns how long that took and how far past `target` it went. */
function settle(hz: number, target: number): { seconds: number; overshoot: number } {
  let seconds = 0;
  let overshoot = 0;
  const direction = Math.sign(target - look.pan) || 1;
  while (stepLook(stops, 1 / hz) && seconds < 5) {
    seconds += 1 / hz;
    overshoot = Math.max(overshoot, (look.pan - target) * direction);
  }
  return { seconds, overshoot };
}

beforeEach(() => {
  resetLook();
  useLookStops.setState({ stops });
});

describe('rubber band', () => {
  it('follows the finger inside the range and less and less past it', () => {
    expect(rubberBand(0.3, range)).toBe(0.3);
    let previous = rubberBand(range[1], range);
    expect(previous).toBe(range[1]);
    for (let i = 1; i <= 200; i++) {
      const shown = rubberBand(range[1] + i * 0.01, range);
      expect(shown).toBeGreaterThan(previous);
      expect(shown - range[1]).toBeLessThan(TOUCH_LOOK.rubberBand);
      previous = shown;
    }
    expect(rubberBand(range[0] - 0.5, range)).toBeLessThan(range[0]);
  });

  it('can be undone, so a new drag continues from where the view is shown', () => {
    for (const raw of [range[0] - 0.4, range[0] - 0.05, 0.2, range[1] + 0.05, range[1] + 0.6]) {
      expect(unRubberBand(rubberBand(raw, range), range)).toBeCloseTo(raw, 9);
    }
  });

  it('springs back inside the range without overshooting', () => {
    look.pan = rubberBand(range[1] + 0.4, range);
    releaseLook(0, stops);
    const { overshoot } = settle(60, range[1]);
    expect(look.pan).toBe(range[1]);
    expect(overshoot).toBeLessThanOrEqual(look.pan - range[1] + 1e-9);
    expect(look.pan).toBeLessThanOrEqual(range[1]);
  });

  it('keeps a flick past the end going briefly, then returns', () => {
    look.pan = range[1] - 0.05;
    releaseLook(3, stops);
    let furthest = look.pan;
    for (let i = 0; i < 240 && stepLook(stops, 1 / 60); i++) furthest = Math.max(furthest, look.pan);
    expect(furthest).toBeGreaterThan(range[1]);
    expect(furthest - range[1]).toBeLessThan(TOUCH_LOOK.rubberBand);
    expect(look.pan).toBe(range[1]);
  });
});

describe('stops', () => {
  it('settles onto a chosen stop with a little spring and no visible bounce', () => {
    useLookStops.getState().goTo('board');
    const { seconds, overshoot } = settle(60, stops.board);
    expect(look.pan).toBe(stops.board);
    expect(overshoot).toBeGreaterThan(0);
    expect(overshoot).toBeLessThan(0.01 * (stops.board - 0));
    expect(seconds).toBeLessThan(1.5);
    expect(useLookStops.getState().nearest).toBe('board');
  });

  it('lands a flick that would stop near a stop exactly on it', () => {
    look.pan = 0.3;
    const rest = stops.board - 0.08;
    releaseLook((rest - look.pan) * TOUCH_LOOK.flingDecay, stops);
    settle(60, stops.board);
    expect(look.pan).toBe(stops.board);
  });

  it('leaves a slow release where it is', () => {
    look.pan = 0.85;
    releaseLook(0.05, stops);
    settle(60, 0.86);
    expect(look.pan).not.toBe(stops.board);
  });

  it('moves the same way at 60 Hz and 120 Hz', () => {
    const run = (hz: number) => {
      resetLook();
      useLookStops.getState().goTo('pc');
      for (let i = 0; i < hz * 0.3; i++) stepLook(stops, 1 / hz);
      return look.pan;
    };
    expect(run(60)).toBeCloseTo(run(120), 9);
  });
});
