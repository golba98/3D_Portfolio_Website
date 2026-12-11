import { useSyncExternalStore } from 'react';
import { COMPACT_MAX_WIDTH, PHONE_LANDSCAPE_MAX_HEIGHT } from '../config/layout';

const NARROW_QUERY = `(max-width: ${COMPACT_MAX_WIDTH}px)`;
const TOUCH_QUERY = '(pointer: coarse)';

// Sideways phones go by screen size: the keyboard shrinks the page (interactive-widget=resizes-content).
export function isCompactScreen(): boolean {
  if (window.matchMedia(NARROW_QUERY).matches) return true;
  return window.matchMedia(TOUCH_QUERY).matches && Math.min(screen.width, screen.height) <= PHONE_LANDSCAPE_MAX_HEIGHT;
}

function subscribe(onChange: () => void): () => void {
  const queries = [window.matchMedia(NARROW_QUERY), window.matchMedia(TOUCH_QUERY)];
  queries.forEach((query) => query.addEventListener('change', onChange));
  window.addEventListener('resize', onChange);
  return () => {
    queries.forEach((query) => query.removeEventListener('change', onChange));
    window.removeEventListener('resize', onChange);
  };
}

/** Small screens get the single-app mobile shell and a lighter 3D scene. */
export function useIsCompact(): boolean {
  return useSyncExternalStore(subscribe, isCompactScreen, () => false);
}
