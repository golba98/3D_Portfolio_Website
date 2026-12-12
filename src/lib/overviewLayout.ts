export interface Size {
  width: number;
  height: number;
}

/** Would these windows, scaled by `scale` and packed into centred rows, fit in `area`? */
function fits(windows: readonly Size[], area: Size, gap: number, scale: number): boolean {
  let rowWidth = 0;
  let rowHeight = 0;
  let height = 0;
  for (const win of windows) {
    const w = win.width * scale;
    const h = win.height * scale;
    if (w > area.width) return false;
    if (rowWidth > 0 && rowWidth + gap + w > area.width) {
      height += rowHeight + gap;
      rowWidth = 0;
      rowHeight = 0;
    }
    rowWidth += (rowWidth > 0 ? gap : 0) + w;
    rowHeight = Math.max(rowHeight, h);
  }
  return height + rowHeight <= area.height;
}

/**
 * How much Activities shrinks the windows: the largest scale, up to `max`
 * (the workspace's own), at which they all fit in rows. Like GNOME's window
 * picker it keeps their sizes relative to each other.
 */
export function windowPickerScale(windows: readonly Size[], area: Size, gap: number, max: number): number {
  if (area.width <= 0 || area.height <= 0) return max;
  let scale = max;
  while (scale > 0.05 && !fits(windows, area, gap, scale)) scale *= 0.95;
  return scale;
}
