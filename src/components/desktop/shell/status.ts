import type { StatusSymbolicName } from '../../icons/statusSymbolic';

export function volumeIcon(volume: number): StatusSymbolicName {
  if (volume <= 0) return 'audio-volume-muted';
  if (volume < 34) return 'audio-volume-low';
  if (volume < 67) return 'audio-volume-medium';
  return 'audio-volume-high';
}

/**
 * The top bar's system indicators, left to right: network, volume, and on a
 * desktop with no battery the power icon. The lock screen and the monitor
 * preview show the same row.
 */
export function statusIcons(state: { wired: boolean; volume: number }): StatusSymbolicName[] {
  return [state.wired ? 'network-wired' : 'network-wired-disconnected', volumeIcon(state.volume), 'system-shutdown'];
}

/** The row's geometry (TopBar.module.css .status), for the preview to paint it in the same place. */
export const STATUS_ROW = {
  icon: 16,
  gap: 8,
  /** From the last icon to the screen's right edge: the bar's 6px padding plus the pill's 12px. */
  right: 18,
} as const;
