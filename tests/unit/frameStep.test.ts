import { expect, it } from 'vitest';
import { frameStep } from '../../src/components/scene/frameStep';

it('starts a glide after a rest with one frame, not the whole pause', () => {
  expect(frameStep(4.2, 'demand', true)).toBeCloseTo(1 / 60);
  expect(frameStep(0.008, 'demand', true)).toBe(0.008);
  expect(frameStep(0.05, 'demand', false)).toBe(0.05);
  expect(frameStep(0.05, 'always', true)).toBe(0.05);
});
