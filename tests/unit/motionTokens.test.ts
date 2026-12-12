import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DURATION, EASE, SPRING, bezierCss, cssSpring, springHop } from '../../src/config/motion';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

/** The custom properties declared in a stretch of CSS, whitespace normalised as Prettier may wrap them. */
function tokens(block: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    found.set(match[1]!, match[2]!.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/,? \)/g, ')').trim());
  }
  return found;
}

const root = tokens(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-reduced-motion')));
const reduced = tokens(css.slice(css.indexOf('@media (prefers-reduced-motion')));
const ms = (seconds: number) => `${Math.round(seconds * 1000)}ms`;

describe('motion tokens', () => {
  it('match the durations and eases script animations use', () => {
    expect(root.get('--duration-fast')).toBe(ms(DURATION.fast));
    expect(root.get('--duration-base')).toBe(ms(DURATION.base));
    expect(root.get('--duration-slow')).toBe(ms(DURATION.slow));
    expect(root.get('--duration-popover')).toBe(ms(DURATION.popover));
    expect(root.get('--duration-close')).toBe(ms(DURATION.close));
    expect(root.get('--delay-label')).toBe(ms(DURATION.labelDelay));
    expect(root.get('--duration-lock')).toBe(ms(DURATION.lock));
    expect(root.get('--delay-lock-hint')).toBe(ms(DURATION.lockHintDelay));
    expect(root.get('--ease-out')).toBe(bezierCss(EASE.out));
    expect(root.get('--ease-in-out')).toBe(bezierCss(EASE.inOut));
    expect(root.get('--ease-in')).toBe(bezierCss(EASE.in));
  });

  it('carry the same springs as framer-motion and the window animations', () => {
    for (const name of ['window', 'overview', 'dock'] as const) {
      const spring = cssSpring(SPRING[name]);
      expect(root.get(`--spring-${name}`), `--spring-${name}`).toBe(spring.easing);
      expect(root.get(`--spring-${name}-duration`)).toBe(`${spring.duration}ms`);
    }
  });

  it('switch every duration off for reduced motion', () => {
    for (const [name] of root) {
      if (/^--(duration|delay)-|^--spring-.*-duration$/.test(name)) expect(reduced.get(name), name).toBe('0ms');
    }
  });
});

describe('cssSpring', () => {
  it('starts at 0, ends at 1 and only overshoots when it bounces', () => {
    for (const name of ['window', 'overview', 'dock'] as const) {
      const points = cssSpring(SPRING[name]).easing.slice(7, -1).split(', ').map(Number);
      expect(points[0]).toBe(0);
      expect(points.at(-1)).toBe(1);
      const peak = Math.max(...points);
      if (SPRING[name].bounce === 0) expect(peak).toBe(1);
      else expect(peak).toBeGreaterThan(1);
    }
  });
});

describe('springHop', () => {
  it('rises to its peak once, then lands with only a slight dip', () => {
    const { samples, duration } = springHop(SPRING.launch);
    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBe(0);
    expect(Math.max(...samples)).toBeCloseTo(1, 9);
    expect(Math.min(...samples)).toBeGreaterThan(-0.1);
    expect(duration).toBeGreaterThan(SPRING.launch.visualDuration);
    expect(duration).toBeLessThan(1.5);
  });
});
