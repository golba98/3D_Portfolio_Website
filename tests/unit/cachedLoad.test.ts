import { describe, expect, it, vi } from 'vitest';
import { cachedLoad } from '../../src/lib/cachedLoad';

describe('cachedLoad', () => {
  it('shares one request and marks it for use() once it resolves', async () => {
    const load = vi.fn(() => Promise.resolve('shell'));
    const get = cachedLoad(load);
    const first = get();
    expect(get()).toBe(first);
    await first;
    await Promise.resolve();
    expect(first).toMatchObject({ status: 'fulfilled', value: 'shell' });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed request', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('shell');
    const get = cachedLoad(load);
    await expect(get()).rejects.toThrow('offline');
    await expect(get()).resolves.toBe('shell');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
