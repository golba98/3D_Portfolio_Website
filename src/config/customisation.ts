import { debugFlags } from '../lib/debugFlags';

/** libadwaita's accent colours (Settings → Appearance). */
export type AccentName = 'blue' | 'teal' | 'green' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple' | 'slate';

/**
 * What the owner changed on their Fedora Workstation. Everything else on the
 * desktop is stock GNOME, and each of these can go back to stock on its own.
 */
export interface Customisation {
  /** Their own wallpaper (public/wallpaper.webp). Stock: a plain default background. */
  wallpaper: boolean;
  /** The Terminal is kitty: flat title strip, xterm palette, black body. Stock: GNOME Console. */
  kittyTerminal: boolean;
  /** Dash to Dock: a floating dock on the desktop with intellihide. Stock: the dash only shows in Activities. */
  dashToDock: boolean;
  /** Blur my Shell: a translucent, blurred dock and Activities background. */
  blurMyShell: boolean;
  /** A black top bar in the light style as well. Stock: black in dark style only. */
  blackTopBar: boolean;
  accent: AccentName;
  /** The Places Status Indicator extension's menu in the top bar. */
  placesMenu: boolean;
  /** gsettings org.gnome.desktop.wm.preferences button-layout. */
  windowButtons: 'appmenu:maximize,close' | 'appmenu:close';
}

export const MY_SETUP: Customisation = {
  wallpaper: true,
  kittyTerminal: true,
  dashToDock: true,
  blurMyShell: true,
  blackTopBar: true,
  accent: 'teal',
  placesMenu: true,
  windowButtons: 'appmenu:maximize,close',
};

export const STOCK_GNOME: Customisation = {
  wallpaper: false,
  kittyTerminal: false,
  dashToDock: false,
  blurMyShell: false,
  blackTopBar: false,
  accent: 'blue',
  placesMenu: false,
  windowButtons: 'appmenu:close',
};

const isFlag = (name: string): name is keyof Customisation => name in STOCK_GNOME;

/** The owner's setup with the named flags (all of them for an empty list) put back to stock. */
export function resolveCustomisation(stock: readonly string[] | null): Customisation {
  if (stock === null) return MY_SETUP;
  const names = stock.length > 0 ? stock.filter(isFlag) : (Object.keys(STOCK_GNOME) as (keyof Customisation)[]);
  const resolved: Customisation = { ...MY_SETUP };
  for (const name of names) Object.assign(resolved, { [name]: STOCK_GNOME[name] });
  return resolved;
}

/** The desktop's setup for this page load; `?stock` in development switches flags back to stock. */
export const customisation: Customisation = resolveCustomisation(debugFlags.stockFlags());
