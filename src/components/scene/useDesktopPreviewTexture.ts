import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { customisation } from '../../config/customisation';
import { SCREEN } from '../../config/scene';
import { LOCK_SCREEN } from '../../config/theme';
import { useDeviceTier } from '../../hooks/useDeviceTier';
import { useViewportSize } from '../../hooks/useViewportSize';
import { loadImage } from '../../lib/images';
import { clamp } from '../../lib/math';
import { onEveryMinute } from '../../lib/minuteTicker';
import type { ScreenRect } from '../../types/scene';
import { drawDesktopPreview, font, previewLayout, type PreviewImages } from './drawDesktopPreview';

/** The lock screen's text, loaded before painting so the canvas doesn't fall back to another font. */
const FONTS = [
  font(LOCK_SCREEN.time.weight, LOCK_SCREEN.time.size),
  font(LOCK_SCREEN.time.weight, LOCK_SCREEN.time.size, true),
  font(LOCK_SCREEN.date.weight, LOCK_SCREEN.date.size),
  font(LOCK_SCREEN.date.weight, LOCK_SCREEN.date.size, true),
];

/**
 * Canvas texture of the desktop preview (the lock screen). It is as many pixels wide as the
 * screen will be on the display when the camera arrives, so it never looks
 * softer than the DOM desktop that replaces it. Rebuilt when the window is
 * resized; redrawn when fonts/images arrive and as each minute starts, for the clock.
 */
export function useDesktopPreviewTexture(screen: ScreenRect): CanvasTexture {
  const invalidate = useThree((s) => s.invalidate);
  const tier = useDeviceTier();
  const maxTextureSize = useThree((s) => s.gl.capabilities.maxTextureSize);
  const viewport = useViewportSize();
  const [images, setImages] = useState<PreviewImages>(() => ({ lockWallpaper: null }));

  useEffect(() => {
    let cancelled = false;
    const wallpaper = customisation.wallpaper ? loadImage(LOCK_SCREEN.wallpaper) : Promise.resolve(null);
    const fonts = Promise.all(FONTS.map((spec) => document.fonts.load(spec))).catch(() => undefined);
    void Promise.all([wallpaper.catch(() => null), fonts, document.fonts.ready.catch(() => undefined)]).then(
      ([lockWallpaper]) => {
        if (!cancelled) setImages({ lockWallpaper });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const layout = useMemo(() => previewLayout(viewport, screen), [viewport, screen]);

  // A GPU texture can't change size in place, so a new size means a new texture.
  const texture = useMemo(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxWidth = Math.min(maxTextureSize, SCREEN.texture.maxWidth[tier]);
    const width = Math.round(clamp(layout.plane.width * dpr, SCREEN.texture.minWidth, maxWidth));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round((width * layout.plane.height) / layout.plane.width);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [layout, maxTextureSize, tier]);

  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const redraw = (): void => {
      drawDesktopPreview(ctx, canvas.width, canvas.height, images, new Date(), layout);
      texture.needsUpdate = true;
      invalidate();
    };
    redraw();
    // Redraw as each minute starts, so the painted clock matches the real one.
    return onEveryMinute(redraw);
  }, [texture, images, layout, invalidate]);

  return texture;
}
