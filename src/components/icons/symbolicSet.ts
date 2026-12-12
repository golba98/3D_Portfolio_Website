import type { IconName } from './Icon';
import { SYMBOLIC } from './adwaitaSymbolic';
import { STATUS_SYMBOLIC, type SymbolicPart } from './statusSymbolic';

interface Part extends SymbolicPart {
  /** Stroked rather than filled, this wide. */
  stroke?: number;
}

/** Glyphs GNOME draws that adwaita-icon-theme doesn't carry. */
const EXTRA = {
  'external-link': [
    { d: 'M9.5 2h4.5v4.5M14 2 7.5 8.5', stroke: 2 },
    { d: 'M12.5 9.5v3.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1h3.5', stroke: 2 },
  ],
  'dark-mode': [{ d: 'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1zm0 2v10a5 5 0 0 0 0-10z', evenOdd: true }],
} as const satisfies Record<string, readonly Part[]>;

export const ICONS: Record<keyof typeof STATUS_SYMBOLIC | keyof typeof SYMBOLIC | keyof typeof EXTRA, readonly Part[]> =
  { ...STATUS_SYMBOLIC, ...SYMBOLIC, ...EXTRA };
export type SymbolicName = keyof typeof ICONS;

/** The desktop's stand-ins for the phone's stroke icons, so shared app code gets Adwaita glyphs there. */
export const SYMBOLIC_FOR: Partial<Record<IconName, SymbolicName>> = {
  user: 'avatar-default',
  'folder-code': 'folder',
  terminal: 'utilities-terminal',
  folder: 'folder',
  file: 'text-x-generic',
  chip: 'applications-system',
  mail: 'mail-unread',
  close: 'window-close',
  minimize: 'window-minimize',
  maximize: 'window-maximize',
  restore: 'window-restore',
  fullscreen: 'view-fullscreen',
  unfullscreen: 'view-restore',
  search: 'edit-find',
  power: 'system-shutdown',
  network: 'network-wired',
  'network-wired': 'network-wired',
  volume: 'audio-volume-high',
  back: 'go-previous',
  chevron: 'go-next',
  external: 'external-link',
  download: 'folder-download',
  'map-pin': 'mark-location',
  package: 'package-x-generic',
  copy: 'edit-copy',
  check: 'object-select',
  film: 'camera-video',
  wifi: 'network-wireless',
  sidebar: 'sidebar-show',
  home: 'user-home',
  'arrow-up': 'go-up',
};
