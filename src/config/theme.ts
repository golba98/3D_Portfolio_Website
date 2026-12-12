import type { AccentName } from './customisation';

/**
 * What canvas previews (the in-scene monitor and phone) share with the DOM.
 * The colours mirror --desk-wallpaper-a and --desk-fg in styles/tokens.css
 * (tests/unit/themeTokens.test.ts keeps them in step); a preview must look
 * like the DOM it crossfades into.
 */
export const DESKTOP_THEME = {
  wallpaperA: '#000000',
  fg: '#ffffff',
  fontSans: "'Adwaita Sans', 'Inter Variable', system-ui, sans-serif",
  /**
   * macOS thickens canvas text, which the desktop turns off for its own
   * (-webkit-font-smoothing: antialiased), so the preview paints a lighter
   * weight there to look the same. Measured against the DOM desktop.
   */
  macTextWeightShift: -200,
} as const;

export interface AccentShades {
  /** libadwaita's accent_bg_color, for fills without text (slider fills, selection rings). */
  bg: string;
  /** accent_color on the dark and light window backgrounds: links, highlighted text, focus rings. */
  dark: string;
  light: string;
  /** A fill that keeps white text at WCAG AA (4.5:1): checked toggles, suggested buttons. */
  strong: string;
  strongHover: string;
  strongActive: string;
}

/**
 * libadwaita's accents. accent_color follows libadwaita (OKLab lightness at
 * least 0.85 on dark, at most 0.5 on light); `strong` is the accent darkened
 * until white text on it passes AA, which libadwaita's own fills don't.
 */
export const ACCENTS: Record<AccentName, AccentShades> = {
  blue: {
    bg: '#3584e4',
    dark: '#81d0ff',
    light: '#0461be',
    strong: '#2374d3',
    strongHover: '#2676d5',
    strongActive: '#1268c6',
  },
  teal: {
    bg: '#2190a4',
    dark: '#7bdff4',
    light: '#007184',
    strong: '#007f93',
    strongHover: '#008296',
    strongActive: '#007387',
  },
  green: {
    bg: '#3a944a',
    dark: '#8de698',
    light: '#15772e',
    strong: '#28853b',
    strongHover: '#2b873e',
    strongActive: '#177930',
  },
  yellow: {
    bg: '#c88800',
    dark: '#ffc057',
    light: '#905300',
    strong: '#a46700',
    strongHover: '#a76900',
    strongActive: '#985b00',
  },
  orange: {
    bg: '#ed5b00',
    dark: '#ff9c5b',
    light: '#b62200',
    strong: '#d24100',
    strongHover: '#d54400',
    strongActive: '#c43300',
  },
  red: {
    bg: '#e62d42',
    dark: '#ff888c',
    light: '#c00023',
    strong: '#e0263e',
    strongHover: '#e3293f',
    strongActive: '#d20932',
  },
  pink: {
    bg: '#d56199',
    dark: '#ffa0d8',
    light: '#a2326c',
    strong: '#bd4b84',
    strongHover: '#bf4d86',
    strongActive: '#af3f78',
  },
  purple: {
    bg: '#9141ac',
    dark: '#fba7ff',
    light: '#8939a4',
    strong: '#9141ac',
    strongHover: '#9a4ab6',
    strongActive: '#85349f',
  },
  slate: {
    bg: '#6f8396',
    dark: '#bbd1e5',
    light: '#526678',
    strong: '#63778a',
    strongHover: '#65788b',
    strongActive: '#586c7e',
  },
};

/** The accent's custom properties for one style, set on the desktop shell. */
export function accentVars(accent: AccentName, scheme: 'dark' | 'light'): Record<string, string> {
  const shades = ACCENTS[accent];
  return {
    '--desk-accent': shades[scheme],
    // For things that stay dark in either style: the black top bar, Activities, the lock screen.
    '--desk-accent-on-dark': shades.dark,
    '--desk-accent-bg': shades.bg,
    '--desk-accent-strong': shades.strong,
    '--desk-accent-strong-hover': shades.strongHover,
    '--desk-accent-strong-active': shades.strongActive,
  };
}

/** Without the owner's wallpaper: a plain dark-blue background, a stand-in for GNOME's default. */
export const STOCK_WALLPAPER = {
  css: 'linear-gradient(160deg, #1c4f8a 0%, #123a6a 45%, #0b2346 100%)',
  stops: [
    [0, '#1c4f8a'],
    [0.45, '#123a6a'],
    [1, '#0b2346'],
  ],
  /** CSS gradient angle: 0deg points up, clockwise. */
  angle: 160,
} as const;

/**
 * The lock screen (LockScreen.module.css), which the monitor preview paints
 * too: GNOME's 72pt time and 20pt date, centred, over the wallpaper blurred
 * (radius 90) and dimmed to 65%.
 */
export const LOCK_SCREEN = {
  wallpaper: '/wallpaper-lock.webp',
  /** Without a blurred image (the stock background), dim it by this much instead. */
  dim: 0.35,
  colour: '#fafafb',
  time: { size: 96, weight: 800, lineHeight: 104 },
  date: { size: 26.67, weight: 400, lineHeight: 36 },
  /** Between the time and the date. */
  gap: 4,
  /** The stack sits this far above the screen's centre, leaving room for the hint below. */
  lift: 24,
} as const;

/** The desktop's "View projects" shortcut (DesktopShell). */
export const DESKTOP_SHORTCUT = {
  icon: '/icons/apps/org.gnome.Builder.svg',
  label: 'View projects',
  iconSize: 64,
} as const;
