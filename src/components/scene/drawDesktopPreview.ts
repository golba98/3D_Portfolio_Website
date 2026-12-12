import { Vector3 } from 'three';
import { customisation } from '../../config/customisation';
import { DESKTOP_THEME, LOCK_SCREEN, STOCK_WALLPAPER } from '../../config/theme';
import { MONITOR_FOCUS } from '../../config/cameraPoses';
import { SCREEN } from '../../config/scene';
import { monitorFocusPose, type CameraState } from '../../lib/cameraMath';
import { formatLockDate, formatTime } from '../../lib/format';
import type { ScreenRect } from '../../types/scene';
import { STATUS_ROW, statusIcons } from '../desktop/shell/status';
import { paintSymbolic } from '../icons/paintSymbolic';

export interface PreviewImages {
  /** The lock screen's blurred wallpaper (null until loaded, or with the stock background). */
  lockWallpaper: HTMLImageElement | null;
}

/** A size in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

export interface PreviewLayout {
  /** The window the DOM desktop will fill. */
  viewport: Size;
  /** The preview plane's size on that window once the camera arrives (it overfills it slightly). */
  plane: Size;
}

/** Stand-in for tall windows that still get the floating desktop (a portrait tablet, say). */
const REFERENCE_VIEWPORT: Size = { width: 1920, height: 1080 };

const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent);

/** The status icons the desktop starts with (store/shell.ts defaults). */
const STATUS = statusIcons({ wired: true, volume: 70 });

/** The text size macTextWeightShift was matched at (the old 13px top bar). */
const SHIFT_SIZE = 13;

/**
 * A canvas font that looks like the DOM's text at `weight`. macOS thickens
 * canvas text (theme.ts#macTextWeightShift) by about the same fraction of a
 * pixel at any size, so the lighter weight that makes up for it shrinks as
 * the text grows. Measure layout with `exact` set: a lighter weight is narrower.
 */
export function font(weight: number, size: number, exact = false): string {
  const shift = MAC && !exact ? Math.round(DESKTOP_THEME.macTextWeightShift * Math.min(1, SHIFT_SIZE / size)) : 0;
  return `${weight + shift} ${size}px ${DESKTOP_THEME.fontSans}`;
}

interface LineStyle {
  size: number;
  weight: number;
  lineHeight: number;
}

/**
 * Draws one line of text centred on `x`, where the DOM puts it in a line box
 * of `lineHeight` starting at `top`: the font's ascent and descent centred in
 * the box, as CSS does.
 */
function fillLine(ctx: CanvasRenderingContext2D, text: string, x: number, top: number, style: LineStyle): void {
  ctx.font = font(style.weight, style.size, true);
  const metrics = ctx.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent ?? style.size * 0.97;
  const descent = metrics.fontBoundingBoxDescent ?? style.size * 0.24;
  ctx.font = font(style.weight, style.size);
  // The lighter macOS weight is narrower too: stretch it back to the DOM text's width.
  const stretch = metrics.width / Math.max(ctx.measureText(text).width, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(stretch, 1);
  ctx.fillText(text, 0, top + (style.lineHeight - (ascent + descent)) / 2 + ascent);
  ctx.restore();
}

/** CSS's linear-gradient(angle, stops) over a box: the line runs through its centre, long enough to reach the corners. */
function cssGradient(
  ctx: CanvasRenderingContext2D,
  box: Size,
  angle: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient {
  const a = (angle * Math.PI) / 180;
  const half = (Math.abs(box.width * Math.sin(a)) + Math.abs(box.height * Math.cos(a))) / 2;
  const dx = Math.sin(a) * half;
  const dy = -Math.cos(a) * half;
  const gradient = ctx.createLinearGradient(
    box.width / 2 - dx,
    box.height / 2 - dy,
    box.width / 2 + dx,
    box.height / 2 + dy,
  );
  stops.forEach(([offset, colour]) => gradient.addColorStop(offset, colour));
  return gradient;
}

/**
 * How big (in the window's CSS pixels) a display's preview plane is once the
 * camera has arrived at `pose`, square-on to it.
 */
export function planeOnScreen(viewport: Size, screen: ScreenRect, pose: CameraState): Size {
  const distance = pose.position.distanceTo(new Vector3(...screen.center)) - SCREEN.surfaceOffset;
  const pxPerMetre = viewport.height / (2 * distance * Math.tan((pose.fov * Math.PI) / 360));
  return {
    width: (screen.width - SCREEN.inset * 2) * pxPerMetre,
    height: (screen.height - SCREEN.inset * 2) * pxPerMetre,
  };
}

/**
 * Where the monitor's preview plane lands on the window at the end of the
 * camera move, from the same maths the camera uses (lib/cameraMath.ts#monitorFocusPose).
 */
export function previewLayout(viewport: Size, screen: ScreenRect): PreviewLayout {
  const vp = viewport.width / Math.max(viewport.height, 1) >= 1.2 ? viewport : REFERENCE_VIEWPORT;
  return { viewport: vp, plane: planeOnScreen(vp, screen, monitorFocusPose(screen, vp.width / vp.height)) };
}

/**
 * Paints the lock screen (LockScreen.module.css), the desktop's first frame
 * after the camera flies into the monitor, for the monitor in the 3D scene.
 * Everything is drawn in the DOM desktop's CSS pixels, relative to the window
 * it will fill, so when the camera arrives the texture lines up with the real
 * lock screen pixel for pixel and the crossfade shows no jump.
 */
export function drawDesktopPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  images: PreviewImages,
  now: Date,
  layout: PreviewLayout,
): void {
  const { viewport: vp, plane } = layout;
  // CSS pixels → texture pixels, with the window's top-left corner as the origin.
  const sx = width / plane.width;
  const sy = height / plane.height;
  const ox = (plane.width - vp.width) / 2;
  const oy = (plane.height - vp.height) / 2;
  ctx.setTransform(sx, 0, 0, sy, ox * sx, oy * sy);

  ctx.fillStyle = '#000';
  ctx.fillRect(-ox, -oy, plane.width, plane.height);
  if (!customisation.wallpaper) {
    // The stock background with the lock screen's veil over it.
    ctx.fillStyle = cssGradient(ctx, vp, STOCK_WALLPAPER.angle, STOCK_WALLPAPER.stops);
    ctx.fillRect(-ox, -oy, plane.width, plane.height);
    ctx.fillStyle = `rgba(0, 0, 0, ${LOCK_SCREEN.dim})`;
    ctx.fillRect(-ox, -oy, plane.width, plane.height);
  } else if (images.lockWallpaper) {
    // DesktopShell.module.css: the wallpaper is --cover-w wide, centred.
    const image = images.lockWallpaper;
    const w = Math.max(vp.width, (vp.height * 16) / 9) / MONITOR_FOCUS.fill;
    const h = (image.naturalHeight / image.naturalWidth) * w;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (vp.width - w) / 2, (vp.height - h) / 2, w, h);
  }

  ctx.fillStyle = LOCK_SCREEN.colour;

  // The panel's status icons (LockScreen.module.css .panel): 16px, 8px apart, 18px from the right.
  STATUS.forEach((name, i) => {
    const step = STATUS_ROW.icon + STATUS_ROW.gap;
    const x = vp.width - STATUS_ROW.right - STATUS_ROW.icon - (STATUS.length - 1 - i) * step;
    paintSymbolic(ctx, name, x, (32 - STATUS_ROW.icon) / 2, STATUS_ROW.icon);
  });

  // The clock (.stack): time and date, LOCK_SCREEN.gap apart, LOCK_SCREEN.lift above the middle.
  const { time, date, gap, lift } = LOCK_SCREEN;
  const top = vp.height / 2 - lift - (time.lineHeight + gap + date.lineHeight) / 2;
  fillLine(ctx, formatTime(now), vp.width / 2, top, time);
  fillLine(ctx, formatLockDate(now), vp.width / 2, top + time.lineHeight + gap, date);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
