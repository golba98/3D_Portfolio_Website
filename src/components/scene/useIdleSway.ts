import { useEffect, useState } from 'react';
import { TIMINGS } from '../../config/timings';
import { FadeEnvelope } from '../../lib/cameraMotion';

const seconds = (): number => performance.now() / 1000;

/**
 * Strength (0 … 1) of the room view's idle drift. While it is above zero this
 * redraws at a low rate; with no input for TIMINGS.swayIdle it fades out and
 * stops, so a page left alone renders nothing at all.
 */
export function useIdleSway(enabled: boolean, invalidate: () => void): FadeEnvelope {
  const [envelope] = useState(() => new FadeEnvelope());

  useEffect(() => {
    let ticker = 0;
    const tick = (): void => {
      if (!document.hidden) invalidate();
      if (envelope.target === 0 && envelope.level(seconds()) === 0) {
        window.clearInterval(ticker);
        ticker = 0;
      }
    };
    const run = (): void => {
      if (!ticker) ticker = window.setInterval(tick, TIMINGS.swayFrame * 1000);
    };

    if (!enabled) {
      envelope.fadeTo(0, seconds(), TIMINGS.swayStop);
      if (envelope.level(seconds()) > 0) run();
      return () => window.clearInterval(ticker);
    }

    let idle = 0;
    let lastWake = -Infinity;
    const wake = (): void => {
      const now = seconds();
      // Pointer events arrive at display rate; re-arming a few times a second is plenty.
      if (now - lastWake < 0.25) return;
      lastWake = now;
      window.clearTimeout(idle);
      idle = window.setTimeout(() => envelope.fadeTo(0, seconds(), TIMINGS.swayFadeOut), TIMINGS.swayIdle * 1000);
      envelope.fadeTo(1, now, TIMINGS.swayFadeIn);
      run();
    };
    let started = false;
    const start = window.setTimeout(() => {
      started = true;
      wake();
    }, TIMINGS.swayDelay * 1000);
    const onInput = (): void => {
      if (started) wake();
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const type of events) window.addEventListener(type, onInput, { passive: true });
    return () => {
      for (const type of events) window.removeEventListener(type, onInput);
      window.clearTimeout(start);
      window.clearTimeout(idle);
      window.clearInterval(ticker);
    };
  }, [enabled, envelope, invalidate]);

  return envelope;
}
