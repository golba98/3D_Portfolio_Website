import { cachedLoad } from '../../lib/cachedLoad';
import type { EntryDevice } from '../../types/experience';

export const loadDesktopShell = cachedLoad(() => import('./DesktopShell'));
export const loadPhoneShell = cachedLoad(() => import('../phone/PhoneShell'));

/** Starts fetching a shell's code, if it hasn't been already. */
export function preloadShell(device: EntryDevice): void {
  (device === 'monitor' ? loadDesktopShell() : loadPhoneShell()).catch(() => undefined);
}
