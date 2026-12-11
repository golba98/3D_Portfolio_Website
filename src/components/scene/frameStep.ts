const RESUME_STEP = 1 / 60;

// On 'demand', the first frame after a rest reports the whole idle time as its delta.
export function frameStep(delta: number, frameloop: 'always' | 'demand' | 'never', resting: boolean): number {
  return frameloop === 'demand' && resting ? Math.min(delta, RESUME_STEP) : delta;
}
