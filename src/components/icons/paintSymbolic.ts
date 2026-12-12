import { STATUS_SYMBOLIC, type StatusSymbolicName } from './statusSymbolic';

/** Paints a status icon on a canvas at (x, y), `size` pixels square, in the current fill style. */
export function paintSymbolic(
  ctx: CanvasRenderingContext2D,
  name: StatusSymbolicName,
  x: number,
  y: number,
  size: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  for (const part of STATUS_SYMBOLIC[name]) {
    ctx.globalAlpha = 'opacity' in part ? part.opacity : 1;
    ctx.fill(new Path2D(part.d), 'evenOdd' in part ? 'evenodd' : 'nonzero');
  }
  ctx.restore();
}
