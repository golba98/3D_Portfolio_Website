import { describe, expect, it } from 'vitest';
import { windowPickerScale } from '../../src/lib/overviewLayout';

describe('windowPickerScale', () => {
  it('keeps a lone window at the workspace scale', () => {
    expect(windowPickerScale([{ width: 800, height: 600 }], { width: 1000, height: 700 }, 24, 0.7)).toBe(0.7);
  });

  it('shrinks windows until every row fits', () => {
    const windows = Array.from({ length: 4 }, () => ({ width: 1000, height: 700 }));
    const scale = windowPickerScale(windows, { width: 1000, height: 700 }, 24, 0.7);
    expect(scale).toBeLessThan(0.5);
    // Two rows of two at this scale fit.
    expect(2 * 1000 * scale + 24).toBeLessThanOrEqual(1000);
    expect(2 * 700 * scale + 24).toBeLessThanOrEqual(700);
  });

  it('copes with an unmeasured area', () => {
    expect(windowPickerScale([{ width: 10, height: 10 }], { width: 0, height: 0 }, 24, 0.7)).toBe(0.7);
  });
});
