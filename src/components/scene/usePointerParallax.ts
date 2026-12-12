import { useEffect, useRef, type RefObject } from 'react';
import { EXPLORE } from '../../config/cameraPoses';
import { shapeParallax } from '../../lib/cameraMotion';

export interface PointerOffset {
  /** -1 (left) … 1 (right) */
  x: number;
  /** -1 (bottom) … 1 (top) */
  y: number;
}

/**
 * Pointer position over the window, for camera parallax: still in the middle,
 * easing in towards the edges. Listens on the window so DOM overlays above the
 * canvas don't interrupt it. Touch and disabled states report the centre.
 */
export function usePointerParallax(enabled: boolean, invalidate: () => void): RefObject<PointerOffset> {
  const offset = useRef<PointerOffset>({ x: 0, y: 0 });

  useEffect(() => {
    offset.current = { x: 0, y: 0 };
    if (!enabled || window.matchMedia('(pointer: coarse)').matches) return;

    const onMove = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse') return;
      invalidate();
      const shape = (v: number): number => shapeParallax(v, EXPLORE.deadZone, EXPLORE.responsePower);
      offset.current = {
        x: shape((event.clientX / window.innerWidth) * 2 - 1),
        y: shape(-((event.clientY / window.innerHeight) * 2 - 1)),
      };
    };
    const onLeave = (): void => {
      invalidate();
      offset.current = { x: 0, y: 0 };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [enabled, invalidate]);

  return offset;
}
