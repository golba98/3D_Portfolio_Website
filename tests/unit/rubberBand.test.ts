import { describe, expect, it } from 'vitest';
import { bandBox, boxesIntersect, itemsInBand } from '../../src/lib/rubberBand';

const box = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });

describe('rubber band selection', () => {
  it('normalises a drag in any direction', () => {
    expect(bandBox(50, 40, 10, 90)).toEqual({ left: 10, top: 40, right: 50, bottom: 90 });
    expect(bandBox(10, 90, 50, 40)).toEqual(bandBox(50, 40, 10, 90));
  });

  it('counts overlap but not touching edges', () => {
    expect(boxesIntersect(box(0, 0, 10, 10), box(5, 5, 10, 10))).toBe(true);
    expect(boxesIntersect(box(0, 0, 10, 10), box(10, 0, 10, 10))).toBe(false);
    expect(boxesIntersect(box(0, 0, 100, 100), box(40, 40, 5, 5))).toBe(true);
  });

  it('selects every item the band crosses', () => {
    const grid = [box(0, 0, 100, 100), box(110, 0, 100, 100), box(0, 110, 100, 100), box(110, 110, 100, 100)];
    expect(itemsInBand(bandBox(90, 90, 120, 95), grid)).toEqual([0, 1]);
    expect(itemsInBand(bandBox(150, 150, 50, 50), grid)).toEqual([0, 1, 2, 3]);
    expect(itemsInBand(bandBox(102, 102, 108, 108), grid)).toEqual([]);
  });
});
