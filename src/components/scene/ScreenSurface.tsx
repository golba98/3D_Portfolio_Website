import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import type { MeshBasicMaterial } from 'three';
import { SCREEN } from '../../config/scene';
import type { ScreenRect } from '../../types/scene';
import { frameStep } from './frameStep';
import { surfacePlacement } from './surfacePlacement';
import { useDesktopPreviewTexture } from './useDesktopPreviewTexture';

interface ScreenSurfaceProps {
  screen: ScreenRect;
  /** 0…1 target brightness; damped so hover feels soft. */
  brightness: number;
}

/**
 * The desktop preview, on a plane fitted over the physical panel. (The
 * exported screen carries the static wallpaper; this adds the live GNOME UI.)
 */
export function ScreenSurface({ screen, brightness }: ScreenSurfaceProps) {
  const texture = useDesktopPreviewTexture(screen);
  const material = useRef<MeshBasicMaterial>(null);
  const level = useRef({ value: brightness });
  const fading = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [brightness, invalidate]);

  const { position, quaternion } = useMemo(() => surfacePlacement(screen), [screen]);

  useFrame(({ frameloop }, frameDelta) => {
    const delta = frameStep(frameDelta, frameloop, !fading.current);
    fading.current = easing.damp(level.current, 'value', brightness, 0.18, delta);
    if (fading.current) invalidate();
    material.current?.color.setScalar(level.current.value);
  });

  return (
    <mesh position={position} quaternion={quaternion} renderOrder={1}>
      <planeGeometry args={[screen.width - SCREEN.inset * 2, screen.height - SCREEN.inset * 2]} />
      <meshBasicMaterial ref={material} map={texture} toneMapped={false} />
    </mesh>
  );
}
