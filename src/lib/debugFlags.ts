/**
 * Dev-only switches for exercising edge cases from the URL, e.g. `/?fallback`.
 * They are compiled out of production builds.
 */
function hasFlag(name: string): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has(name);
}

function flagValue(name: string): string | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

export const debugFlags = {
  forceFallback: (): boolean => hasFlag('fallback'),
  /** `?pose=introSide|presentation|monitorFocus|phoneFocus` holds the camera there, for tuning config/cameraPoses.ts. */
  heldPose: (): string | null => flagValue('pose'),
  /** `?fx=off` turns the high-tier scene effects off (config/scene.ts EFFECTS). */
  noEffects: (): boolean => flagValue('fx') === 'off',
  /**
   * `?handoff` holds the 3D screen and an invisible desktop after entering the
   * monitor, until `window.__revealDesktop()`, so tests can compare the two frames.
   */
  holdHandoff: (): boolean => hasFlag('handoff'),
  /**
   * `?stock` puts every desktop customisation back to stock GNOME;
   * `?stock=dashToDock,accent` only those (config/customisation.ts).
   */
  stockFlags: (): string[] | null => {
    const value = flagValue('stock');
    if (value === null) return null;
    return value.split(',').filter(Boolean);
  },
};
