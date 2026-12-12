import { create } from 'zustand';
import { useExperience } from './experience';

export type ColorScheme = 'dark' | 'light';
/** The top-bar menu that's open, if any. */
export type ShellPanel = 'calendar' | 'quick-settings' | 'places' | null;
export type QuickToggle = 'wired' | 'wifi' | 'bluetooth' | 'nightLight' | 'doNotDisturb';

const SCHEME_KEY = 'desktop-color-scheme';

function savedScheme(): ColorScheme {
  try {
    return localStorage.getItem(SCHEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

interface ShellState {
  /** Settings → Appearance: dark unless the visitor switched Dark Style off (remembered). */
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => void;
  /**
   * The lock screen is up. Null until the visitor locks or unlocks: then it's
   * up if they came in through the 3D monitor (see isLocked).
   */
  locked: boolean | null;
  lock: () => void;
  unlock: () => void;
  /** The desktop has finished fading in over the 3D scene (the lock screen's hint waits for it). */
  revealed: boolean;
  /** Activities is showing the app grid rather than the windows. */
  appGrid: boolean;
  setAppGrid: (appGrid: boolean) => void;
  panel: ShellPanel;
  setPanel: (panel: ShellPanel) => void;
  wired: boolean;
  wifi: boolean;
  bluetooth: boolean;
  nightLight: boolean;
  doNotDisturb: boolean;
  toggle: (name: QuickToggle) => void;
  /** 0–100. */
  volume: number;
  brightness: number;
  setVolume: (volume: number) => void;
  setBrightness: (brightness: number) => void;
}

/** The GNOME shell's own state: style, lock screen, top-bar menus and Quick Settings. */
export const useShell = create<ShellState>()((set) => ({
  colorScheme: savedScheme(),
  setColorScheme: (colorScheme) => {
    try {
      localStorage.setItem(SCHEME_KEY, colorScheme);
    } catch {
      /* Private mode: it lasts this visit only. */
    }
    set({ colorScheme });
  },
  locked: null,
  lock: () => set({ locked: true, panel: null }),
  unlock: () => set({ locked: false }),
  revealed: false,
  appGrid: false,
  setAppGrid: (appGrid) => set({ appGrid }),
  panel: null,
  setPanel: (panel) => set({ panel }),
  wired: true,
  wifi: false,
  bluetooth: true,
  nightLight: false,
  doNotDisturb: false,
  toggle: (name) => set((state) => ({ [name]: !state[name] })),
  volume: 70,
  brightness: 100,
  setVolume: (volume) => set({ volume: Math.round(Math.min(100, Math.max(0, volume))) }),
  setBrightness: (brightness) => set({ brightness: Math.round(Math.min(100, Math.max(0, brightness))) }),
}));

export const isLocked = (state: ShellState): boolean =>
  state.locked ?? useExperience.getState().desktopEntry === 'monitor';

/** Leaving the desktop: the next visit starts over (the colour scheme and toggles stay). */
export const resetShell = (): void => useShell.setState({ locked: null, revealed: false, panel: null, appGrid: false });
