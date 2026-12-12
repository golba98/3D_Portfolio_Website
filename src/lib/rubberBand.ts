/** A box in one coordinate space: a scroller's content, say. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The box a drag from (x0, y0) to (x1, y1) covers, whichever way it went. */
export function bandBox(x0: number, y0: number, x1: number, y1: number): Box {
  return { left: Math.min(x0, x1), top: Math.min(y0, y1), right: Math.max(x0, x1), bottom: Math.max(y0, y1) };
}

/** Whether two boxes overlap; boxes that only touch along an edge don't. */
export function boxesIntersect(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** The indexes of the items a rubber band touches. */
export function itemsInBand(band: Box, items: readonly Box[]): number[] {
  return items.flatMap((item, i) => (boxesIntersect(band, item) ? [i] : []));
}
